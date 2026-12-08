"""Response schemas for secure ingredient and product label OCR."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

SupportedImageFormat = Literal["jpeg", "png", "webp"]
MAX_PRODUCT_OCR_TEXT_LENGTH = 400


class OcrSchema(BaseModel):
    """Strict base schema forbidding unexpected properties."""

    model_config = ConfigDict(extra="forbid")


class OcrLineItem(OcrSchema):
    """Single text line detected by OCR with confidence score."""

    text: str
    confidence: float = Field(ge=0.0, le=1.0)


class OcrTokenPreview(OcrSchema):
    """Parsed candidate ingredient token with mapped OCR confidence flag."""

    original_text: str
    confidence: float = Field(ge=0.0, le=1.0)
    low_confidence: bool
    suggestion: str | None = None
    known_name: bool = False


class OcrExtractResponse(OcrSchema):
    """Candidate OCR transcription requiring explicit user review before analysis."""

    detected_format: SupportedImageFormat
    image_width: int = Field(ge=1)
    image_height: int = Field(ge=1)
    raw_transcription: str
    extracted_ingredients_text: str
    mean_confidence: float = Field(ge=0.0, le=1.0)
    low_confidence_count: int = Field(ge=0)
    lines: list[OcrLineItem]
    tokens: list[OcrTokenPreview]
    requires_user_confirmation: Literal[True] = True
    privacy_note: str = (
        "The scanner discards the image after extraction."
    )


class ProductOcrResponse(OcrSchema):
    """Ordered package-front text for an editable product search."""

    text: str = Field(min_length=1, max_length=MAX_PRODUCT_OCR_TEXT_LENGTH)
