"""Photo OCR endpoints for ingredient lists and package fronts."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Request, UploadFile
from starlette.concurrency import run_in_threadpool

from app.core.rate_limit import SlidingWindowRateLimiter
from app.schemas.common import ErrorResponse
from app.schemas.ocr import OcrExtractResponse, ProductOcrResponse
from app.services.ocr import (
    MAX_UPLOAD_BYTES,
    LabelOcrService,
    extract_product_label_text,
    get_ocr_service,
)

OcrServiceDep = Annotated[LabelOcrService, Depends(get_ocr_service)]
UploadFileDep = Annotated[
    UploadFile,
    File(..., description="JPEG, PNG, or WebP ingredient label photo"),
]


def _enforce_ocr_rate_limit(request: Request) -> None:
    limiter: SlidingWindowRateLimiter | None = getattr(
        request.app.state, "ocr_limiter", None
    )
    if limiter is not None:
        limiter.check(request)


router = APIRouter(
    prefix="/api/ocr",
    tags=["ocr"],
    dependencies=[Depends(_enforce_ocr_rate_limit)],
    responses={
        413: {"model": ErrorResponse, "description": "Image exceeds 5 MB limit"},
        422: {"model": ErrorResponse, "description": "Invalid image or unreadable text"},
        429: {"model": ErrorResponse, "description": "OCR rate limit exceeded"},
    },
)


async def _read_ocr_upload(file: UploadFile) -> bytes:
    try:
        return await file.read(MAX_UPLOAD_BYTES + 1)
    finally:
        await file.close()


@router.post(
    "/extract",
    response_model=OcrExtractResponse,
    summary="Extract candidate ingredient text from a label photo (confirmation required)",
)
async def extract_label_text(
    ocr_service: OcrServiceDep,
    file: UploadFileDep,
) -> OcrExtractResponse:
    """Read bounded upload bytes in memory, strip EXIF, and return reviewable OCR tokens."""
    return await run_in_threadpool(ocr_service.extract_from_bytes, await _read_ocr_upload(file))


@router.post(
    "/product",
    response_model=ProductOcrResponse,
    summary="Extract text from a photo of the front of a product",
)
async def extract_product_text(
    file: Annotated[UploadFile, File(..., description="JPEG, PNG, or WebP package front photo")],
) -> ProductOcrResponse:
    return await run_in_threadpool(extract_product_label_text, await _read_ocr_upload(file))
