"""Secure, ephemeral in-memory OCR service for cosmetic packaging.

Security & privacy controls:
- Strict magic-byte allowlist (JPEG, PNG, WebP) verified before image decoding.
- Hard 5 MB payload cap and 16 MP decompression-bomb guard.
- In-memory decoding (`BytesIO`), automatic EXIF orientation transpose + metadata stripping,
  and zero temporary or persistent files written to disk.
- Flags low-confidence tokens (`< 0.85`) and requires user confirmation prior to analysis.
"""

import ctypes
import gc
import io
import logging
import re
import warnings
from dataclasses import dataclass
from difflib import SequenceMatcher
from functools import lru_cache
from itertools import pairwise
from pathlib import Path
from threading import Lock
from typing import Annotated, Protocol

import numpy as np
from fastapi import Depends, HTTPException, status
from PIL import Image, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError

from app.api.dependencies import request_repository
from app.repositories.base import IngredientRepository
from app.schemas.knowledge import normalize_lookup_key
from app.schemas.ocr import (
    MAX_PRODUCT_OCR_TEXT_LENGTH,
    OcrExtractResponse,
    OcrLineItem,
    OcrTokenPreview,
    ProductOcrResponse,
    SupportedImageFormat,
)
from app.services.parser import parse_ingredient_list

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_IMAGE_PIXELS = 16_000_000  # 16 MP decompression bomb cap
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS
MAX_OCR_DIMENSION = 1280
LOW_CONFIDENCE_THRESHOLD = 0.85
ENGLISH_RECOGNIZER = (
    Path(__file__).resolve().parents[1] / "assets" / "ocr" / "en_PP-OCRv5_rec_mobile.onnx"
)

_INGREDIENTS_SECTION_RE = re.compile(
    r"^[\s•·*▪▸\-–—]*(?:(active|inactive|other|full|key|complete|all)\s+)?"
    r"[iIl1]ngred[iIl1]ents?(?:\s+list)?\b(?:\s*\(inci\))?"
    r"|^[\s•·*▪▸\-–—]*(?:inci(?:\s+(?:names?|list))?|composition)\b",
    re.IGNORECASE,
)
_INLINE_INGREDIENTS_RE = re.compile(
    r"(?:^|(?<=[\s•·|]))(?:(active|inactive|other|full|key|complete)\s+)?"
    r"ingredients(?:\s*\(inci\))?\s*[:\-–—]\s*",
    re.IGNORECASE,
)
_LIKELY_INCI_TERM_RE = re.compile(
    r"\b(?:aqua|water|eau|alcohol|acid|oxide|butter|extract|oil|dimethicone|"
    r"phenoxyethanol|parfum|fragrance|niacinamide|panthenol|ceramide|octocrylene|"
    r"homosalate|avobenzone|polysorbate|cetearyl|cetyl|stearyl|xanthan|carbomer|"
    r"copolymer|edta|sorbate|citrate|hydroxide|betaine|peptide|collagen|squalane|"
    r"allantoin|bisabolol|caffeine|urea|lanolin|petrolatum|titanium|zinc|silica|"
    r"kaolin|mica|ci\s*\d{5})\b"
    r"|\w*(?:glycerin|glycerol|glycol|siloxane|paraben|cinnamate|salicylate|"
    r"benzoate|stearate|palmitate|oleate|laurate|myristate|triazone|"
    r"methoxydibenzoylmethane|acrylate\w*|glucoside|sulfate|sulphate|"
    r"hyaluron\w*|tocopher\w*)\b",
    re.IGNORECASE,
)
_NON_INGREDIENT_SECTION_RE = re.compile(
    r"(?:^|(?<=[\s.;•·]))(?:"
    r"drug facts|purposes?|uses?|usage|warnings?|cautions?|precautions?|"
    r"directions?(?:\s+(?:for|to)\s+use)?|how to (?:use|apply)|"
    r"methods?\s+of\s+use|mode\s+of\s+use|way\s+to\s+use|instructions?(?:\s+for\s+use)?|"
    r"recommended\s+use|to\s+use\s*:|application\s*:|"
    r"other information|storage(?:\s+instructions?)?|store\s+in\b|"
    r"sun protection measures|questions(?: or comments)?|"
    r"for external use|keep out of reach|avoid contact|"
    r"patch\s+test|discontinue\s+use|if\s+irritation|in\s+case\s+of|"
    r"(?:key\s+)?benefits\s*:|features\s*:|"
    r"consumer\s+care|customer\s+care|helpline|toll[\s\-]*free|feedback|"
    r"country\s+of\s+origin|best\s+before|use\s+before|shelf\s+life|"
    r"(?:manufactured|marketed|distributed|imported|packed|packaged|formulated|developed)"
    r"(?:\s*(?:&|and)\s*(?:marketed|packed|distributed))?\s+(?:by|for|in)\b|"
    r"(?:mktd|mfd|mfg)\.?\s*(?:&|and)?\s*(?:mktd|mfd|mfg)?\.?\s*(?:by|lic\.?\s*no)"
    r")\b",
    re.IGNORECASE,
)
_PACKAGING_LINE_RE = re.compile(
    r"^(?:(?:manufactured|distributed|marketed|imported|packed|packaged)\s+(?:by|for|in)|"
    r"(?:mktd|mfd|mfg)\.?\s*(?:by|date|lic)|made in|country\s+of\s+origin|"
    r"net\s+(?:wt|weight|contents|vol)|(?:lot|batch|lic|license|mfg\.?\s*lic)\.?\s*(?:no|number)|"
    r"(?:exp|expiry|expiration|mfg|m\.?r\.?p\.?)(?=\s*[:.\d₹])|mrp\b|rs\.?\s*\d|₹\s*\d|"
    r"incl\.?\s+of\s+all\s+taxes|best\s+before|use\s+before|spf\s*\d+|"
    r"suitable\s+for\b|clinically\s+(?:proven|tested)\b|dermatologically\s+tested\b|"
    r"\d+(?:[.,]\d+)?\s*(?:ml|fl\.?\s*oz|oz|g))\b",
    re.IGNORECASE,
)
_PROSE_OR_COMPANY_LINE_RE = re.compile(
    r"^(?:apply|reapply|massage|gently|shake|wash|rinse|rub|spread|smooth|"
    r"store|keep|avoid|discontinue|consult|do\s+not|for\s+best|suitable\s+for|"
    r"clinically|dermatologically)\s+\w+"
    r"|\b(?:pvt\.?\s*ltd\.?|private\s+limited|limited|ltd\.|inc\.|llc|corp\.|"
    r"wellness\s+company|company|laboratories|industries|industrial\s+(?:area|estate)|"
    r"plot\s+no\.?|sector\s+\d+|pin\s*[:\-]?\s*\d{6}|regd\.?\s*(?:office|trademark))\b"
    r"|(?:https?://|www\.|\b\S+@\S+\.\S+\b|\b1800[\s\-]?\d{3,}\b)",
    re.IGNORECASE,
)
_ACTIVE_PURPOSE_RE = re.compile(r"^(?:purposes?|sunscreen)\s*[:.]?$", re.IGNORECASE)
_ACTIVE_AMOUNT_RE = re.compile(
    r"\s+(?:\.{2,}\s*)?\d+(?:[.,]\d+)?\s*%[.\s]*(?:sunscreen[.\s]*)?(?=$|[,;•·])",
    re.IGNORECASE,
)
_LIST_SEPARATORS = (",", ";", "•", "·")


def _release_native_memory() -> None:
    """Encourage Python and Linux glibc to return freed OCR buffers to the OS."""
    gc.collect()
    try:
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except OSError:
        pass


class OcrEngine(Protocol):
    """Pluggable OCR backend protocol accepting an RGB uint8 numpy image array."""

    def extract_lines(self, rgb_image: np.ndarray) -> list[tuple[str, float]]:
        """Return ordered `(line_text, confidence_0_to_1)` tuples."""
        ...


class RapidOcrEngine(OcrEngine):
    """Local CPU ONNX OCR engine using `rapidocr-onnxruntime` (no external binary/API)."""

    def __init__(self) -> None:
        from rapidocr_onnxruntime import RapidOCR

        # Bound detector resolution via limit_type="max", disable the extra angle
        # classifier (EXIF orientation is already applied), and keep single-item
        # recognition batches with 1 intra-op thread so peak ONNX memory stays
        # under ~280 MB inside 512 MB free-tier containers.
        self._engine = RapidOCR(
            det_limit_side_len=736,
            det_limit_type="max",
            use_cls=False,
            rec_batch_num=1,
            max_side_len=MAX_OCR_DIMENSION,
            intra_op_num_threads=1,
            inter_op_num_threads=1,
            rec_model_path=str(ENGLISH_RECOGNIZER),
        )
        self._lock = Lock()

    def extract_lines(self, rgb_image: np.ndarray) -> list[tuple[str, float]]:
        from rapidocr_onnxruntime.utils.infer_engine import ONNXRuntimeError

        # RapidOCR accepts RGB/BGR ndarray and returns `(result_list, elapse)`
        try:
            with self._lock:
                raw_results, _ = self._engine(rgb_image)
        except (ONNXRuntimeError, MemoryError) as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    "OCR processing is temporarily unavailable due to memory limits. "
                    "Try cropping closer to the label text."
                ),
            ) from exc
        finally:
            _release_native_memory()
        if not raw_results:
            return []

        extracted: list[tuple[str, float]] = []
        for item in raw_results:
            if not isinstance(item, (list, tuple)) or len(item) < 3:
                continue
            text = str(item[1]).strip()
            try:
                conf = float(item[2])
            except (TypeError, ValueError):
                conf = 0.0
            conf = max(0.0, min(1.0, conf))
            if text:
                extracted.append((text, round(conf, 4)))
        return extracted


def detect_safe_image_format(raw_bytes: bytes) -> SupportedImageFormat:
    """Inspect magic bytes strictly; never trust client filename or Content-Type."""
    if len(raw_bytes) < 12:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Uploaded file is empty or too small to be a valid image.",
        )
    if raw_bytes[:3] == b"\xff\xd8\xff":
        return "jpeg"
    if raw_bytes[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP":
        return "webp"

    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        detail="Unsupported file format. Please upload a valid JPEG, PNG, or WebP label photo.",
    )


def _decode_and_sanitize_image(
    raw_bytes: bytes,
) -> tuple[SupportedImageFormat, np.ndarray, int, int]:
    """Validate size and format, decode safely, strip EXIF, and normalize size."""
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Image exceeds the 5 MB maximum upload limit.",
        )

    detected_format = detect_safe_image_format(raw_bytes)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            opened_ctx = Image.open(io.BytesIO(raw_bytes))
        with opened_ctx as opened:
            width, height = opened.size
            if width <= 0 or height <= 0 or (width * height) > MAX_IMAGE_PIXELS:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Image dimensions exceed maximum safe bounds (16 MP).",
                )
            transposed = ImageOps.exif_transpose(opened)
            rgb = transposed.convert("RGB")
            orig_w, orig_h = rgb.size

            longest = max(orig_w, orig_h)
            if longest > MAX_OCR_DIMENSION:
                scale = MAX_OCR_DIMENSION / float(longest)
                resized_w = max(1, int(round(orig_w * scale)))
                resized_h = max(1, int(round(orig_h * scale)))
                rgb = rgb.resize((resized_w, resized_h), Image.Resampling.LANCZOS)

            array = np.asarray(rgb, dtype=np.uint8)
            return detected_format, array, orig_w, orig_h
    except HTTPException:
        raise
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Image dimensions exceed maximum safe bounds (16 MP).",
        ) from exc
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Uploaded image file appears corrupted or unreadable.",
        ) from exc


def _join_ingredient_lines(lines: list[OcrLineItem]) -> str:
    values = [line.text for line in lines]
    if len(parse_ingredient_list(" ".join(values))) < 2:
        return "\n".join(values)
    # Keep ordinary line wraps in names, but respect a period at a line boundary.
    parts = [values[0]]
    for previous, value in pairwise(values):
        parts.extend(("\n" if previous.endswith(".") else " ", value))
    return "".join(parts)


def _find_unheaded_list(
    lines: list[OcrLineItem], known_ingredient_names: frozenset[str]
) -> list[OcrLineItem]:
    """Use a delimited list or exact known names when the heading is outside the crop."""
    groups: list[list[OcrLineItem]] = []
    known_rows: list[OcrLineItem] = []
    current: list[OcrLineItem] = []
    for line in lines:
        stop = _NON_INGREDIENT_SECTION_RE.search(line.text)
        value = line.text[: stop.start()].rstrip() if stop else line.text
        if _PACKAGING_LINE_RE.match(value) or _PROSE_OR_COMPANY_LINE_RE.search(value):
            current = []
            if stop:
                break
            continue
        tokens = parse_ingredient_list(value)
        value_line = OcrLineItem(text=value, confidence=line.confidence)
        if (
            len(tokens) == 1
            and (
                tokens[0].normalized_text in known_ingredient_names
                or (
                    len(value) <= 64
                    and _LIKELY_INCI_TERM_RE.search(value) is not None
                    and not any(ch in value for ch in ":?!%")
                )
            )
        ):
            known_rows.append(value_line)
        starts_list = value.endswith(_LIST_SEPARATORS) or len(tokens) > 1
        continues_list = current and current[-1].text.endswith(_LIST_SEPARATORS)
        if value and (starts_list or continues_list):
            if not current:
                groups.append(current)
            current.append(value_line)
        else:
            current = []
        if stop:
            break

    best_list = max(
        groups,
        key=lambda group: len(parse_ingredient_list(_join_ingredient_lines(group))),
        default=[],
    )
    if len(parse_ingredient_list(_join_ingredient_lines(best_list))) > 1:
        return best_list
    return known_rows


def _isolate_ingredient_sections(
    lines: list[OcrLineItem], known_ingredient_names: frozenset[str]
) -> tuple[list[list[OcrLineItem]], bool]:
    """Keep ingredient text in order and omit the surrounding label sections."""
    sections: list[list[OcrLineItem]] = []
    current: list[OcrLineItem] | None = None
    active_ingredients = False
    for line in lines:
        value = line.text
        match = _INGREDIENTS_SECTION_RE.match(value)
        if not match:
            inline = _INLINE_INGREDIENTS_RE.search(value)
            if inline and inline.start() <= 28:
                match = inline
        if match:
            current = []
            sections.append(current)
            active_ingredients = (match.group(1) or "").lower() == "active"
            value = value[match.end() :].lstrip(" :.-–—")
        if current is None:
            continue
        if active_ingredients and _ACTIVE_PURPOSE_RE.fullmatch(value):
            continue
        stop = _NON_INGREDIENT_SECTION_RE.search(value)
        if stop:
            value = value[: stop.start()].rstrip()
        if _PACKAGING_LINE_RE.match(value) or _PROSE_OR_COMPANY_LINE_RE.search(value):
            current = None
            continue
        if active_ingredients:
            value = _ACTIVE_AMOUNT_RE.sub("", value)
        if value:
            current.append(OcrLineItem(text=value, confidence=line.confidence))
        if stop:
            current = None

    if sections:
        return sections, True
    return [_find_unheaded_list(lines, known_ingredient_names)], False


def _enhance_for_retry(rgb_image: np.ndarray) -> np.ndarray:
    """Flatten uneven illumination, sharpen text, and enlarge small labels."""
    image = Image.fromarray(rgb_image).convert("L")
    # At one sixteenth of the resolution, blurring removes letters but preserves shadows.
    background = image.resize(
        (max(1, round(image.width / 16)), max(1, round(image.height / 16))),
        Image.Resampling.BILINEAR,
    ).filter(ImageFilter.GaussianBlur(2))
    # Leave room for dark print on bright packaging and light print on dark packaging.
    midpoint = 220 if ImageStat.Stat(background).median[0] >= 128 else 35
    lighting = np.asarray(background.resize(image.size, Image.Resampling.BILINEAR), dtype=np.int16)
    relative = np.asarray(image, dtype=np.int16) - lighting
    image = Image.fromarray(np.clip(midpoint + relative * 4, 0, 255).astype(np.uint8))
    scale = min(1.5, MAX_OCR_DIMENSION / max(image.size))
    if scale > 1:
        image = image.resize(
            (round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS
        )
    image = image.filter(ImageFilter.UnsharpMask(radius=1.4, percent=100, threshold=2))
    return np.asarray(image.convert("RGB"), dtype=np.uint8)


def _estimate_token_confidence(token_text: str, lines: list[OcrLineItem]) -> float:
    """Map a parsed token to the lowest confidence among matching OCR lines."""
    if not lines:
        return 0.0
    lowered_token = token_text.lower()
    matching_scores: list[float] = []

    for line in lines:
        lowered_line = line.text.lower()
        if lowered_token in lowered_line or lowered_line in lowered_token:
            matching_scores.append(line.confidence)
            continue
        # Check word overlap for multi-line wrapped INCI names
        words = [w for w in re.split(r"[\s,/()\-]+", lowered_token) if len(w) >= 4]
        if words and any(w in lowered_line for w in words):
            matching_scores.append(line.confidence)

    if matching_scores:
        return round(min(matching_scores), 4)
    return round(sum(ln.confidence for ln in lines) / len(lines), 4)


def _split_extracts(text: str) -> list[str]:
    """Recover missing delimiters between consecutive extract names, preserving the spelling."""
    if len(text) > 180 or any(mark in text for mark in "()[]"):
        return [text]
    marks = [
        word for word in re.finditer(r"\b[a-z]{6,8}\b", text, re.IGNORECASE)
        if SequenceMatcher(None, word[0].lower(), "extract").ratio() >= 0.84
    ]
    if len(marks) < 2:
        return [text]
    parts = []
    offset = 0
    for mark in marks:
        if not any(char.isalpha() for char in text[offset:mark.start()]):
            return [text]
        parts.append(text[offset:mark.end()].strip())
        offset = mark.end()
    tail = text[offset:].strip()
    if tail:
        parts[-1] += " " + tail
    return parts


def _spelling_suggestion(name: str, known: frozenset[str]) -> str | None:
    """Suggest only a close printed name. Ingredient identity still goes through resolution."""
    if not known or name in known or len(name) < 5 or len(name) > 75 or "(" in name:
        return None
    compact = name.replace(" ", "")
    spaced = [candidate for candidate in known if candidate.replace(" ", "") == compact]
    if len(spaced) == 1:
        return spaced[0].title()
    if re.fullmatch(r"[a-z]+1", name) and name[:-1] + "l" in known:
        return (name[:-1] + "l").title()
    if any(char.isdigit() for char in name):
        return None
    cleaned = re.sub(r"[^a-z ]", "", name)
    parts = cleaned.split()
    if not parts:
        return None
    candidates = []
    for candidate in known:
        words = candidate.split()
        if len(words) != len(parts) or not all(word.isascii() and word.isalpha() for word in words):
            continue
        if any(
            SequenceMatcher(None, word, target).ratio() < 0.72
            for word, target in zip(parts, words, strict=True)
        ):
            continue
        score = SequenceMatcher(None, cleaned, candidate).ratio()
        if score >= 0.8:
            candidates.append((score, candidate))
    candidates.sort(reverse=True)
    if not candidates or (len(candidates) > 1 and candidates[0][0] - candidates[1][0] < 0.05):
        return None
    return candidates[0][1].title()


@dataclass(frozen=True, slots=True)
class _OcrRead:
    lines: list[OcrLineItem]
    ingredient_text: str
    tokens: list[OcrTokenPreview]
    has_heading: bool

    @property
    def needs_enhancement(self) -> bool:
        if (
            len(self.tokens) < 2
            or not self.has_heading
            or self.ingredient_text.endswith(_LIST_SEPARATORS)
        ):
            return True
        # When a clear headed section already yielded >= 8 tokens, skip a 2nd full
        # ONNX pass unless more than a quarter of tokens actually had low line confidence.
        if len(self.tokens) >= 8:
            weak_lines = sum(
                token.confidence < LOW_CONFIDENCE_THRESHOLD for token in self.tokens
            )
            return weak_lines > max(1, len(self.tokens) // 4)
        return any(token.low_confidence for token in self.tokens)

    def improves_on(self, original: "_OcrRead") -> bool:
        if not self.tokens:
            return False
        if not original.tokens:
            return True
        if original.has_heading and not self.has_heading:
            return False
        if len(self.tokens) < len(original.tokens):
            return False
        known = sum(token.known_name for token in self.tokens)
        original_known = sum(token.known_name for token in original.tokens)
        if known != original_known:
            return known > original_known
        confident = sum(not token.low_confidence for token in self.tokens)
        original_confident = sum(not token.low_confidence for token in original.tokens)
        if len(self.tokens) > len(original.tokens) or confident != original_confident:
            return confident > original_confident
        confidence_gain = (
            sum(token.confidence for token in self.tokens)
            - sum(token.confidence for token in original.tokens)
        ) / len(self.tokens)
        return confidence_gain > 0.02


class LabelOcrService:
    """Validates uploaded label images and extracts reviewable ingredient text."""

    def __init__(
        self, engine: OcrEngine, known_ingredient_names: frozenset[str] = frozenset()
    ) -> None:
        self._engine = engine
        self._known_ingredient_names = known_ingredient_names

    def extract_from_bytes(self, raw_bytes: bytes) -> OcrExtractResponse:
        detected_format, rgb_array, orig_w, orig_h = _decode_and_sanitize_image(raw_bytes)
        read = self._transcribe(rgb_array)
        if read.needs_enhancement:
            enhanced_read = self._transcribe(_enhance_for_retry(rgb_array))
            if enhanced_read.improves_on(read):
                read = enhanced_read
        if not read.tokens:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=(
                    "The scanner couldn't extract ingredient text from this image. Try a close-up "
                    "that includes the Ingredients heading or the list with its separators, "
                    "or use Type / Paste."
                ),
            )

        mean_conf = round(
            sum(item.confidence for item in read.lines) / len(read.lines), 4
        )

        return OcrExtractResponse(
            detected_format=detected_format,
            image_width=orig_w,
            image_height=orig_h,
            raw_transcription="\n".join(item.text for item in read.lines),
            extracted_ingredients_text=read.ingredient_text,
            mean_confidence=mean_conf,
            low_confidence_count=sum(token.low_confidence for token in read.tokens),
            lines=read.lines,
            tokens=read.tokens,
            requires_user_confirmation=True,
        )

    def _transcribe(self, image: np.ndarray) -> _OcrRead:
        lines = [
            OcrLineItem(text=text, confidence=confidence)
            for text, confidence in self._engine.extract_lines(image)
        ]
        normalized = [
            OcrLineItem(text=" ".join(line.text.split()), confidence=line.confidence)
            for line in lines
        ]
        sections, has_heading = _isolate_ingredient_sections(
            normalized, self._known_ingredient_names
        )
        ingredient_lines = [line for section in sections for line in section]
        text = "\n".join(_join_ingredient_lines(section) for section in sections if section)
        tokens = []
        split_names = False
        for ingredient in parse_ingredient_list(text):
            parts = _split_extracts(ingredient.original_text)
            split_names |= len(parts) > 1
            for part in parts:
                confidence = _estimate_token_confidence(part, ingredient_lines)
                key = normalize_lookup_key(part) if len(parts) > 1 else ingredient.normalized_text
                suggestion = (
                    None if ingredient.detected_nano_qualifier else
                    _spelling_suggestion(key, self._known_ingredient_names)
                )
                tokens.append(OcrTokenPreview(
                    original_text=part,
                    confidence=confidence,
                    low_confidence=confidence < LOW_CONFIDENCE_THRESHOLD or len(parts) > 1
                    or suggestion is not None,
                    suggestion=suggestion,
                    known_name=key in self._known_ingredient_names,
                ))
        if split_names:
            text = ", ".join(token.original_text for token in tokens)
        return _OcrRead(lines, text, tokens, has_heading)


@lru_cache
def _get_default_rapid_ocr_engine() -> OcrEngine:
    return RapidOcrEngine()


def warm_ocr_engine() -> None:
    """Pre-load the ONNX models in the background so the first phone scan is fast."""
    try:
        _get_default_rapid_ocr_engine()
    except Exception as exc:
        logging.getLogger("labellens.ocr").warning("OCR warmup skipped (%s)", type(exc).__name__)


def _read_product_label_text(engine: OcrEngine, image: np.ndarray) -> str:
    text = "\n".join(line.strip() for line, _ in engine.extract_lines(image) if line.strip())
    text = text[:MAX_PRODUCT_OCR_TEXT_LENGTH].strip()
    words = re.findall(r"[^\W\d_]{3,}", text)
    # A few letters and digits can come from glare or a cropped logo.
    return text if len(words) >= 2 or any(len(word) >= 7 for word in words) else ""


def extract_product_label_text(raw_bytes: bytes) -> ProductOcrResponse:
    """Read printed product text without opening the ingredient repository."""
    _, rgb_image, _, _ = _decode_and_sanitize_image(raw_bytes)
    engine = _get_default_rapid_ocr_engine()
    text = _read_product_label_text(engine, rgb_image)
    if not text:
        text = _read_product_label_text(engine, _enhance_for_retry(rgb_image))
    if not text:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                "The scanner couldn't read enough of the front label. Try a close-up with the "
                "brand and product name in focus, or type them in Find Product."
            ),
        )
    return ProductOcrResponse(text=text)


def get_ocr_service(
    repository: Annotated[IngredientRepository, Depends(request_repository)],
) -> LabelOcrService:
    """FastAPI dependency returning a `LabelOcrService` backed by local RapidOCR."""
    known_names = {
        normalize_lookup_key(name)
        for ingredient in repository.list_reviewed_ingredients()
        for name in (ingredient.canonical_inci, *ingredient.synonyms)
    }
    known_names.update(
        normalize_lookup_key(entry.alias) for entry in repository.list_ambiguous_aliases()
    )
    return LabelOcrService(_get_default_rapid_ocr_engine(), frozenset(known_names))
