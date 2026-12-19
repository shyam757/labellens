"""Security, validation, and real-image extraction tests for the photo OCR routes."""

import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.core.config import Settings
from app.main import create_app
from app.services.ocr import LabelOcrService, get_ocr_service


class _FakeMixedConfidenceEngine:
    """Deterministic stub OCR engine testing low-confidence token flagging."""

    def extract_lines(self, _rgb_image: np.ndarray) -> list[tuple[str, float]]:
        return [
            ("DAILY SUN FLUID SPF 50", 0.99),
            ("Ingredients: Aqua, Glycerin,", 0.96),
            ("Zinc Oxide, Phenoxyethano1", 0.62),
        ]


def _make_png_bytes(width: int = 640, height: int = 220, text: str | None = None) -> bytes:
    image = Image.new("RGB", (width, height), color=(255, 255, 255))
    if text:
        draw = ImageDraw.Draw(image)
        draw.text((24, 60), text, fill=(0, 0, 0))
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture
def client() -> TestClient:
    settings = Settings(
        app_env="test",
        ocr_rate_limit_per_minute=30,
    )
    return TestClient(create_app(settings_override=settings))


def test_ocr_rejects_spoofed_non_image_magic_bytes(client: TestClient) -> None:
    svg_xss = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    response = client.post(
        "/api/ocr/extract",
        files={"file": ("spoofed.png", svg_xss, "image/png")},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "JPEG, PNG, or WebP" in response.json()["error"]["message"]


def test_ocr_rejects_corrupted_png_payload_without_traceback(client: TestClient) -> None:
    corrupt_png = b"\x89PNG\r\n\x1a\n" + b"not-a-valid-png-chunk-stream"
    response = client.post(
        "/api/ocr/extract",
        files={"file": ("corrupt.png", corrupt_png, "image/png")},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "Traceback" not in response.text


def test_ocr_rejects_oversized_upload_over_5mb(client: TestClient) -> None:
    oversized = b"\x89PNG\r\n\x1a\n" + (b"\x00" * (5 * 1024 * 1024 + 128))
    response = client.post(
        "/api/ocr/extract",
        files={"file": ("huge.png", oversized, "image/png")},
    )
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


def test_ocr_isolates_ingredients_section_and_flags_low_confidence_tokens() -> None:
    app = create_app(settings_override=Settings(app_env="test"))
    app.dependency_overrides[get_ocr_service] = lambda: LabelOcrService(
        engine=_FakeMixedConfidenceEngine()
    )
    local_client = TestClient(app)

    png_bytes = _make_png_bytes()
    response = local_client.post(
        "/api/ocr/extract",
        files={"file": ("label.png", png_bytes, "image/png")},
    )
    assert response.status_code == 200
    body = response.json()

    assert body["detected_format"] == "png"
    assert body["requires_user_confirmation"] is True
    assert "DAILY SUN FLUID" in body["raw_transcription"]
    assert body["extracted_ingredients_text"] == "Aqua, Glycerin, Zinc Oxide, Phenoxyethano1"
    assert body["low_confidence_count"] == 2

    tokens_by_name = {t["original_text"]: t for t in body["tokens"]}
    assert tokens_by_name["Aqua"]["low_confidence"] is False
    assert tokens_by_name["Zinc Oxide"]["low_confidence"] is True
    assert tokens_by_name["Phenoxyethano1"]["low_confidence"] is True


def test_real_rapidocr_engine_extracts_rendered_cosmetic_label_image(
    client: TestClient,
) -> None:
    img = Image.new("RGB", (1600, 900), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    names = [
        "Shea Butter",
        "Stearic Acid",
        "Cetostearyl Alcohol",
        "Polysorbate 80",
        "Phenoxyethanol",
        "Parfum",
    ]
    for row, line in enumerate(["Ingredients:", *names, "Directions: Apply as directed"]):
        draw.text((50, 120 + row * 42), line, fill=(25, 25, 25), font_size=32)
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    response = client.post(
        "/api/ocr/extract",
        files={"file": ("synthetic_label.png", buf.getvalue(), "image/png")},
    )
    assert response.status_code == 200
    body = response.json()
    assert [token["original_text"].lower() for token in body["tokens"]] == [
        name.lower() for name in names
    ]
    assert body["requires_user_confirmation"] is True


def test_ocr_retries_once_when_first_pass_only_finds_a_heading() -> None:
    class RetryEngine:
        def __init__(self) -> None:
            self.shapes: list[tuple[int, ...]] = []

        def extract_lines(self, image: np.ndarray) -> list[tuple[str, float]]:
            self.shapes.append(image.shape)
            if len(self.shapes) == 1:
                return [("Ingredients:", 0.90)]
            return [("Ingredients: Shea Butter, Stearic Acid", 0.90)]

    engine = RetryEngine()
    result = LabelOcrService(engine=engine).extract_from_bytes(_make_png_bytes())
    assert engine.shapes == [(220, 640, 3), (330, 960, 3)]
    assert result.extracted_ingredients_text == "Shea Butter, Stearic Acid"
    assert result.requires_user_confirmation


def test_ocr_extracts_only_names_from_drug_facts_ingredient_sections() -> None:
    class SunscreenLabelEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [
                ("Drug Facts", 0.99),
                ("Active ingredients Purpose", 0.92),
                ("Zinc Oxide 12% ...... Sunscreen", 0.97),
                ("Titanium Dioxide 4%", 0.96),
                ("Sunscreen", 0.95),
                ("Uses helps prevent sunburn", 0.98),
                ("Apply to all exposed skin", 0.98),
                ("Inactive ingredients Aqua, Glycerin,", 0.97),
                ("Neopentyl Glycol Diheptanoate. Questions or comments? Call us", 0.96),
                ("Manufactured for Example Cosmetics", 0.92),
            ]

    result = LabelOcrService(SunscreenLabelEngine()).extract_from_bytes(_make_png_bytes())

    assert result.extracted_ingredients_text == (
        "Zinc Oxide\nTitanium Dioxide\nAqua, Glycerin, Neopentyl Glycol Diheptanoate."
    )
    assert "12% ...... Sunscreen" in result.raw_transcription
    assert "Uses helps prevent sunburn" in result.raw_transcription
    assert "Manufactured for Example Cosmetics" in result.raw_transcription
    assert result.requires_user_confirmation


def test_ocr_keeps_a_wrapped_cropped_list_without_its_heading() -> None:
    class CroppedLabelEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [
                ("UV DEFENSE GEL", 0.93),
                ("SPF 50 PA++++", 0.95),
                ("Aqua, Glycerin, C12-15 Alkyl", 0.96),
                ("Benzoate, Novel Extract", 0.94),
                ("50 mL / 1.7 fl oz", 0.94),
                ("Example Cosmetics", 0.94),
            ]

    result = LabelOcrService(CroppedLabelEngine()).extract_from_bytes(_make_png_bytes())

    assert result.extracted_ingredients_text == (
        "Aqua, Glycerin, C12-15 Alkyl Benzoate, Novel Extract"
    )
    assert [token.original_text for token in result.tokens] == [
        "Aqua",
        "Glycerin",
        "C12-15 Alkyl Benzoate",
        "Novel Extract",
    ]


def test_ocr_preserves_detail_from_large_valid_label_photos() -> None:
    class DetailEngine:
        shape = None

        def extract_lines(self, image):
            self.shape = image.shape
            return [("Ingredients: Aqua, Glycerin, Phenoxyethanol", 0.99)]

    engine = DetailEngine()
    result = LabelOcrService(engine).extract_from_bytes(_make_png_bytes(width=3800, height=1500))
    assert result.image_width == 3800
    assert engine.shape == (505, 1280, 3)


def test_ocr_rejects_packaging_with_no_identifiable_ingredient_list() -> None:
    class FrontLabelEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [
                ("UV DEFENSE GEL", 0.93),
                ("SPF 50 PA++++", 0.95),
                ("50 mL / 1.7 fl oz", 0.94),
            ]

    app = create_app(settings_override=Settings(app_env="test"))
    app.dependency_overrides[get_ocr_service] = lambda: LabelOcrService(FrontLabelEngine())
    response = TestClient(app).post(
        "/api/ocr/extract",
        files={"file": ("front.png", _make_png_bytes(), "image/png")},
    )

    assert response.status_code == 422
    assert "couldn't extract ingredient text" in response.json()["error"]["message"]


def test_product_ocr_extracts_ordered_text_from_front_without_ingredient_list(
    client: TestClient,
) -> None:
    image = Image.new("RGB", (1100, 720), color="white")
    draw = ImageDraw.Draw(image)
    lines = ("HIMALAYA", "SUN PROTECT ULTRA LIGHT", "SPF 50 PA++++", "LIGHT TINT")
    for row, line in enumerate(lines):
        draw.text((65, 100 + row * 105), line, fill="black", font_size=52)
    photo = io.BytesIO()
    image.save(photo, format="PNG")

    response = client.post(
        "/api/ocr/product", files={"file": ("front.png", photo.getvalue(), "image/png")}
    )

    assert response.status_code == 200
    assert response.json() == {"text": "\n".join(lines)}


@pytest.mark.parametrize("first_read", [[("  +++  ", 0.91)], [("7", 0.82), ("UONOS", 0.76)]])
def test_product_ocr_retries_when_the_first_pass_finds_no_readable_text(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, first_read: list[tuple[str, float]],
) -> None:
    class RetryEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return next(reads)

    reads = iter([first_read, [("UV DEFENSE GEL", 0.92)]])
    monkeypatch.setattr("app.services.ocr._get_default_rapid_ocr_engine", RetryEngine)
    response = client.post(
        "/api/ocr/product", files={"file": ("front.png", _make_png_bytes(), "image/png")}
    )

    assert response.status_code == 200
    assert response.json() == {"text": "UV DEFENSE GEL"}


def test_product_ocr_bounds_transcription_for_product_lookup(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    class LongLabelEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [("BRAND", 0.99), ("X" * 500, 0.99)]

    monkeypatch.setattr("app.services.ocr._get_default_rapid_ocr_engine", LongLabelEngine)
    response = client.post(
        "/api/ocr/product", files={"file": ("front.png", _make_png_bytes(), "image/png")}
    )

    assert response.status_code == 200
    assert response.json() == {"text": "BRAND\n" + "X" * 394}


def test_product_ocr_suggests_a_close_up_when_the_front_is_unreadable(client: TestClient) -> None:
    response = client.post(
        "/api/ocr/product", files={"file": ("blank.png", _make_png_bytes(), "image/png")}
    )

    assert response.status_code == 422
    assert "close-up" in response.json()["error"]["message"]
    assert "product name" in response.json()["error"]["message"]


def test_product_ocr_rejects_fragments_when_the_retry_is_also_unreadable(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FragmentEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [("7", 0.82), ("UONOS", 0.76)]

    monkeypatch.setattr("app.services.ocr._get_default_rapid_ocr_engine", FragmentEngine)
    response = client.post(
        "/api/ocr/product", files={"file": ("front.png", _make_png_bytes(), "image/png")}
    )
    assert response.status_code == 422
    assert "in focus" in response.json()["error"]["message"]


def test_product_ocr_rejects_invalid_image(client: TestClient) -> None:
    response = client.post(
        "/api/ocr/product", files={"file": ("spoofed.png", b"<svg>not a photo</svg>", "image/png")}
    )

    assert response.status_code == 422
    assert "JPEG, PNG, or WebP" in response.json()["error"]["message"]


def test_product_ocr_rejects_image_over_16_megapixels(client: TestClient) -> None:
    photo = _make_png_bytes(width=4000, height=4001)
    response = client.post(
        "/api/ocr/product", files={"file": ("large.png", photo, "image/png")}
    )

    assert response.status_code == 422
    assert "16 MP" in response.json()["error"]["message"]


def test_product_ocr_rejects_oversized_image_upload(client: TestClient) -> None:
    oversized = b"\x00" * (5 * 1024 * 1024 + 1)
    response = client.post(
        "/api/ocr/product", files={"file": ("huge.png", oversized, "image/png")}
    )

    assert response.status_code == 413
    assert "5 MB" in response.json()["error"]["message"]


def test_product_ocr_bounds_the_request_before_parsing_multipart(client: TestClient) -> None:
    response = client.post(
        "/api/ocr/product",
        headers={"Content-Type": "multipart/form-data", "Content-Length": str(6 * 1024 * 1024)},
        content=b"not multipart",
    )

    assert response.status_code == 413
    assert response.json()["error"]["message"] == "The request exceeds the size limit."


def test_product_and_ingredient_ocr_share_the_rate_limit() -> None:
    app = create_app(settings_override=Settings(app_env="test", ocr_rate_limit_per_minute=1))
    app.dependency_overrides[get_ocr_service] = lambda: LabelOcrService(
        engine=_FakeMixedConfidenceEngine()
    )
    limited_client = TestClient(app)
    upload = {"file": ("label.png", _make_png_bytes(), "image/png")}

    assert limited_client.post("/api/ocr/extract", files=upload).status_code == 200
    assert limited_client.post("/api/ocr/product", files=upload).status_code == 429


def test_ocr_separates_merged_extracts_and_only_suggests_spelling(monkeypatch, client):
    class MergedExtracts:
        def extract_lines(self, _image):
            return [(
                "Ingredients: Shea butet, G#pe extact Apple extracP Strawberry extact, "
                "Polysorbate, Polysorbate80, wneatoeno",
                0.76,
            )]

    monkeypatch.setattr("app.services.ocr._get_default_rapid_ocr_engine", MergedExtracts)
    response = client.post("/api/ocr/extract", files={"file": ("label.png", _make_png_bytes())})
    assert response.status_code == 200
    report = response.json()
    tokens = {item["original_text"]: item for item in report["tokens"]}
    assert list(tokens) == [
        "Shea butet", "G#pe extact", "Apple extracP", "Strawberry extact",
        "Polysorbate", "Polysorbate80", "wneatoeno",
    ]
    assert tokens["Shea butet"]["suggestion"] == "Shea Butter"
    assert tokens["G#pe extact"]["suggestion"] == "Grape Extract"
    assert tokens["Apple extracP"]["suggestion"] == "Apple Extract"
    assert tokens["Strawberry extact"]["suggestion"] == "Strawberry Extract"
    assert tokens["Polysorbate"]["suggestion"] is None
    assert tokens["Polysorbate80"]["suggestion"] == "Polysorbate 80"
    assert tokens["wneatoeno"]["suggestion"] is None
    assert "Shea butet" in report["extracted_ingredients_text"]


@pytest.mark.parametrize("names", [("Aqua",), ("Zinc Oxide", "Glycerin")])
def test_ocr_keeps_exact_known_names_in_headingless_unpunctuated_crops(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, names: tuple[str, ...]
) -> None:
    class VerticalCropEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [("UV DEFENSE GEL", 0.93), *((name, 0.95) for name in names)]

    monkeypatch.setattr("app.services.ocr._get_default_rapid_ocr_engine", VerticalCropEngine)
    response = client.post(
        "/api/ocr/extract",
        files={"file": ("crop.png", _make_png_bytes(), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["extracted_ingredients_text"] == "\n".join(names)
    assert [token["original_text"] for token in body["tokens"]] == list(names)


def test_ocr_retries_an_incomplete_read_and_keeps_more_reliable_ingredients() -> None:
    class PartialLabelEngine:
        def __init__(self) -> None:
            self.responses = iter([
                [("Ingredients: Aqua, Glycerin,", 0.93)],
                [("Ingredients: Aqua, Glycerin, Stearic Acid", 0.93)],
            ])

        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return next(self.responses)

    result = LabelOcrService(PartialLabelEngine()).extract_from_bytes(_make_png_bytes())

    assert result.extracted_ingredients_text == "Aqua, Glycerin, Stearic Acid"
    assert result.requires_user_confirmation


def test_ocr_retains_the_original_ingredient_read_when_enhancement_loses_the_section() -> None:
    class DegradedLabelEngine:
        def __init__(self) -> None:
            self.pass_count = 0

        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            self.pass_count += 1
            if self.pass_count == 1:
                return [("Ingredients: Aqua, Glycerin, Novel Extract", 0.82)]
            return [("Aqua, Glycerin, Nov3l Extract, Broad Spectrum", 0.97)]

    engine = DegradedLabelEngine()
    result = LabelOcrService(engine).extract_from_bytes(_make_png_bytes())

    assert engine.pass_count == 2
    assert result.extracted_ingredients_text == "Aqua, Glycerin, Novel Extract"
    assert result.low_confidence_count == 3


def test_ocr_keeps_a_fuller_original_read_when_enhancement_recovers_only_the_heading() -> None:
    class ShortenedLabelEngine:
        def __init__(self) -> None:
            self.responses = iter([
                [("Aqua, Glycerin, Novel Extract", 0.93)],
                [("Ingredients: Aqua, Glycerin", 0.98)],
            ])

        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return next(self.responses)

    result = LabelOcrService(ShortenedLabelEngine()).extract_from_bytes(_make_png_bytes())

    assert result.extracted_ingredients_text == "Aqua, Glycerin, Novel Extract"


def test_real_rapidocr_recovers_faint_ingredients_under_uneven_lighting(
    client: TestClient,
) -> None:
    width, height = 1200, 750
    x = np.linspace(-1, 1, width)
    lighting = np.uint8(130 + 95 * np.exp(-8 * x**2) - 40 * x)
    background = np.tile(lighting, (height, 1))
    ink = Image.new("L", (width, height))
    draw = ImageDraw.Draw(ink)
    draw.text((65, 90), "DAILY DEFENSE SPF 50", fill=255, font_size=48)
    draw.text((85, 200), "Ingredients:", fill=145, font_size=33)
    draw.text(
        (85, 251),
        "Aqua, Glycerin, Diethylamino Hydroxybenzoyl Hexyl Benzoate,",
        fill=73,
        font_size=29,
    )
    draw.text((85, 300), "Ethylhexyl Triazone, Phenoxyethanol, Parfum", fill=87, font_size=29)
    draw.text(
        (85, 372), "Directions Apply liberally before sun exposure", fill=125, font_size=35
    )
    image = Image.fromarray(np.uint8(background - np.asarray(ink, dtype=float) * (15 / 255)))
    photo = io.BytesIO()
    image.save(photo, format="PNG")

    response = client.post(
        "/api/ocr/extract",
        files={"file": ("faint_label.png", photo.getvalue(), "image/png")},
    )

    assert response.status_code == 200
    body = response.json()
    assert [token["original_text"].lower() for token in body["tokens"]] == [
        "aqua",
        "glycerin",
        "diethylamino hydroxybenzoyl hexyl benzoate",
        "ethylhexyl triazone",
        "phenoxyethanol",
        "parfum",
    ]
    assert "directions" in body["raw_transcription"].lower()


def test_ocr_rate_limiter_enforces_429() -> None:
    app = create_app(
        settings_override=Settings(app_env="test", ocr_rate_limit_per_minute=1)
    )
    app.dependency_overrides[get_ocr_service] = lambda: LabelOcrService(
        engine=_FakeMixedConfidenceEngine()
    )
    limited_client = TestClient(app)
    png_bytes = _make_png_bytes()

    first = limited_client.post(
        "/api/ocr/extract",
        files={"file": ("a.png", png_bytes, "image/png")},
    )
    assert first.status_code == 200

    second = limited_client.post(
        "/api/ocr/extract",
        files={"file": ("b.png", png_bytes, "image/png")},
    )
    assert second.status_code == 429
    assert second.json()["error"]["code"] == "RATE_LIMITED"


def test_rapid_ocr_engine_maps_onnx_memory_exhaustion_to_503(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services.ocr import RapidOcrEngine

    engine = RapidOcrEngine.__new__(RapidOcrEngine)
    engine._lock = __import__("threading").Lock()

    def raise_oom(_img: np.ndarray) -> tuple[None, None]:
        raise MemoryError("simulated allocation failure")

    engine._engine = raise_oom
    monkeypatch.setattr("app.services.ocr._get_default_rapid_ocr_engine", lambda: engine)

    response = client.post(
        "/api/ocr/extract",
        files={"file": ("label.png", _make_png_bytes(), "image/png")},
    )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
    assert "memory limits" in response.json()["error"]["message"]


def test_ocr_recognizes_prefixed_or_garbled_headings_and_skips_redundant_second_pass() -> None:
    class ClearMultiIngredientEngine:
        def __init__(self) -> None:
            self.calls = 0

        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            self.calls += 1
            return [
                (
                    "• Full lngredients: Aqua, Glycerin, Niacinamide, Zinc Oxide, "
                    "Titanium Dioxide, Cetearyl Alcohol, Stearic Acid, Polysorbate 80, "
                    "Phenoxyethano1, Parfum",
                    0.95,
                ),
            ]

    engine = ClearMultiIngredientEngine()
    result = LabelOcrService(
        engine, known_ingredient_names=frozenset({"phenoxyethanol", "aqua", "glycerin"})
    ).extract_from_bytes(_make_png_bytes())

    assert engine.calls == 1
    assert result.extracted_ingredients_text.startswith("Aqua, Glycerin, Niacinamide")


def test_ocr_extracts_curved_bottle_inci_lines_without_heading_or_commas() -> None:
    class CurvedCloseUpEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [
                ("SUNBLOCK 50 ml", 0.92),
                ("Ethylhexyl Methoxycinnamate", 0.94),
                ("Butyrospermum Parkii Butter", 0.93),
                ("Sodium Hyaluronate", 0.95),
            ]

    result = LabelOcrService(CurvedCloseUpEngine()).extract_from_bytes(_make_png_bytes())
    assert result.extracted_ingredients_text == (
        "Ethylhexyl Methoxycinnamate\nButyrospermum Parkii Butter\nSodium Hyaluronate"
    )


def test_ocr_excludes_method_of_use_company_address_and_packaging_noise() -> None:
    class BackLabelWithUsageAndCompanyEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [
                ("HIMALAYA WELLNESS COMPANY", 0.98),
                ("Ingredients: Aqua, Glycerin, Zinc Oxide,", 0.96),
                ("Niacinamide, Phenoxyethanol, Parfum Method of Use:", 0.95),
                (
                    "Apply evenly on face, neck, and exposed areas 15 mins before sun exposure.",
                    0.97,
                ),
                ("Reapply every 2 hours for best results.", 0.96),
                (
                    "Manufactured & Marketed by: Himalaya Wellness Company, Makali, Bengaluru",
                    0.95,
                ),
                ("Customer Care: 1800-208-1930 | care@himalayawellness.com", 0.96),
                ("MRP Rs. 299 (Incl. of all taxes) Best before 36 months", 0.95),
            ]

    result = LabelOcrService(BackLabelWithUsageAndCompanyEngine()).extract_from_bytes(
        _make_png_bytes()
    )
    assert result.extracted_ingredients_text == (
        "Aqua, Glycerin, Zinc Oxide, Niacinamide, Phenoxyethanol, Parfum"
    )
    assert "Apply" not in result.extracted_ingredients_text
    assert "Himalaya" not in result.extracted_ingredients_text
    assert "1800" not in result.extracted_ingredients_text


def test_ocr_unheaded_crop_ignores_comma_separated_company_address_and_usage() -> None:
    class UnheadedCropWithCompanyEngine:
        def extract_lines(self, _image: np.ndarray) -> list[tuple[str, float]]:
            return [
                ("Apply evenly on face, neck, and arms before going outdoors.", 0.96),
                ("Aqua, Glycerin, Niacinamide, Phenoxyethanol", 0.95),
                ("Example Skincare Pvt. Ltd., Plot No. 12, Sector 4, Mumbai 400001", 0.97),
            ]

    result = LabelOcrService(UnheadedCropWithCompanyEngine()).extract_from_bytes(
        _make_png_bytes()
    )
    assert result.extracted_ingredients_text == "Aqua, Glycerin, Niacinamide, Phenoxyethanol"
