"""INCI-aware, linear-time (`O(n)`) deterministic ingredient list parser.

Design guarantees:
- Zero nested regex quantifiers (immune to ReDoS on adversarial inputs).
- Preserves chemical locant commas (`1,2-Hexanediol`, `1,2,3-Propanetriol`, `N,N-...`).
- Preserves slashes (`Caprylic/Capric Triglyceride`) and parentheticals (`Water (Aqua)`,
  `CI 77891 (Titanium Dioxide)`).
- Detects `(nano)` / `[nano]` qualifiers without losing original label text.
- Preserves duplicate entries in order while marking `is_duplicate` and `first_occurrence_position`.
"""

from dataclasses import dataclass

_HEADER_PREFIXES: tuple[str, ...] = (
    "active ingredients:",
    "inactive ingredients:",
    "other ingredients:",
    "ingredients:",
    "composition:",
    "inci:",
)

_LOCANT_LETTERS: frozenset[str] = frozenset({"n", "o", "s", "r", "d", "l"})


@dataclass(frozen=True, slots=True)
class ParsedIngredientToken:
    """Single parsed entry from a raw cosmetic ingredient list."""

    position: int
    original_text: str
    normalized_text: str
    detected_nano_qualifier: bool
    is_duplicate: bool
    first_occurrence_position: int | None


def _strip_leading_label_header(text: str) -> str:
    """Remove leading 'Ingredients:' style prefixes without regex backtracking."""
    stripped = text.lstrip()
    lowered = stripped.lower()
    for prefix in _HEADER_PREFIXES:
        if lowered.startswith(prefix):
            return stripped[len(prefix) :].lstrip()
    return stripped


def _is_chemical_locant_comma(text: str, idx: int) -> bool:
    """Return True if `text[idx]` is part of an IUPAC chemical locant like `1,2-Hexanediol`."""
    n = len(text)
    if idx <= 0 or idx >= n - 1:
        return False

    prev_char = text[idx - 1]

    # Case 1: Digit before comma, e.g. `1,2-Hexanediol` or `1,2,3-Propanetriol`
    if prev_char.isdigit():
        # Ensure the token preceding the digit(s) is start-of-token, whitespace, '-', or ','
        k = idx - 1
        while k >= 0 and text[k].isdigit():
            k -= 1
        if k >= 0 and text[k] not in (" ", "\t", "\n", "\r", ",", ";", "(", "[", "-"):
            return False

        # Look right past optional single space for digits followed by ',' or '-'
        j = idx + 1
        if j < n and text[j] == " ":
            j += 1
        digit_start = j
        while j < n and text[j].isdigit():
            j += 1
        if j > digit_start and j < n and text[j] in ("-", ","):
            return True
        return False

    # Case 2: Single-letter chemical locant before comma, e.g. `N,N-Dimethyl...`
    if prev_char.lower() in _LOCANT_LETTERS:
        before_prev = text[idx - 2] if idx >= 2 else " "
        if before_prev in (" ", "\t", "\n", "\r", ",", ";", "(", "["):
            j = idx + 1
            if j + 1 < n and text[j].lower() in _LOCANT_LETTERS and text[j + 1] in ("-", ","):
                return True

    return False


def _split_top_level_tokens(raw_text: str) -> list[str]:
    """Single-pass `O(n)` scanner splitting ingredient tokens safely outside brackets/parens."""
    tokens: list[str] = []
    buf: list[str] = []
    paren_depth = 0
    bracket_depth = 0

    for idx, ch in enumerate(raw_text):
        if ch == "(":
            paren_depth += 1
            buf.append(ch)
        elif ch == ")":
            if paren_depth > 0:
                paren_depth -= 1
            buf.append(ch)
        elif ch == "[":
            bracket_depth += 1
            buf.append(ch)
        elif ch == "]":
            if bracket_depth > 0:
                bracket_depth -= 1
            buf.append(ch)
        elif paren_depth == 0 and bracket_depth == 0 and ch in (";", "\n", "\r", "•", "·"):
            tokens.append("".join(buf))
            buf.clear()
        elif paren_depth == 0 and bracket_depth == 0 and ch == ",":
            if _is_chemical_locant_comma(raw_text, idx):
                buf.append(ch)
            else:
                tokens.append("".join(buf))
                buf.clear()
        else:
            buf.append(ch)

    if buf:
        tokens.append("".join(buf))
    return tokens


def _clean_display_token(raw_token: str) -> str:
    """Trim outer punctuation/headers while keeping original casing and parentheticals."""
    cleaned = _strip_leading_label_header(raw_token).strip()
    # Strip trailing period or footnote asterisks commonly printed at the end of INCI lists
    while cleaned and cleaned[-1] in (".", "*", "†"):
        cleaned = cleaned[:-1].rstrip()
    while cleaned and cleaned[0] in ("*", "†", "-"):
        cleaned = cleaned[1:].lstrip()
    # Collapse internal runs of whitespace/tabs to single spaces
    return " ".join(cleaned.split())


def _extract_nano_and_normalize(display_token: str) -> tuple[str, bool]:
    """Normalize token for lookup and detect `(nano)` / `[nano]` suffixes."""
    lowered = display_token.lower()
    detected_nano = False

    for marker in ("(nano)", "[nano]"):
        if marker in lowered:
            detected_nano = True
            lowered = lowered.replace(marker, " ")

    normalized = " ".join(lowered.split()).strip()
    return normalized, detected_nano


def parse_ingredient_list(raw_text: str) -> list[ParsedIngredientToken]:
    """Parse raw label text into ordered, normalized tokens without dropping unknowns or dupes."""
    preprocessed = _strip_leading_label_header(raw_text)
    raw_segments = _split_top_level_tokens(preprocessed)

    results: list[ParsedIngredientToken] = []
    first_seen_by_norm: dict[str, int] = {}

    for segment in raw_segments:
        display = _clean_display_token(segment)
        if not display:
            continue
        # Skip standalone boilerplate disclaimers like "[+/- May Contain]" if empty of substance
        if display.lower() in ("may contain", "+/-", "[+/-]"):
            continue

        normalized, has_nano = _extract_nano_and_normalize(display)
        if not normalized:
            continue

        position = len(results) + 1
        first_pos = first_seen_by_norm.get(normalized)
        is_duplicate = first_pos is not None
        if not is_duplicate:
            first_seen_by_norm[normalized] = position

        results.append(
            ParsedIngredientToken(
                position=position,
                original_text=display,
                normalized_text=normalized,
                detected_nano_qualifier=has_nano,
                is_duplicate=is_duplicate,
                first_occurrence_position=first_pos,
            )
        )

    return results
