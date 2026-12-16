"""FastAPI application entrypoint and global middleware/error configuration."""

import logging
import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.routes.analyze import router as analyze_router
from app.api.routes.explain import router as explain_router
from app.api.routes.health import router as health_router
from app.api.routes.ocr import router as ocr_router
from app.api.routes.regulatory import router as regulatory_router
from app.api.routes.voice import router as voice_router
from app.core.config import Settings, get_settings
from app.core.rate_limit import SlidingWindowRateLimiter
from app.core.security import (
    RequestBodyLimitMiddleware,
    SecurityHeadersMiddleware,
    add_security_headers,
)
from app.repositories.json_repo import build_ingredient_repository, get_ingredient_repository
from app.schemas.common import ErrorBody, ErrorDetail, ErrorResponse
from app.services.ocr import MAX_UPLOAD_BYTES, warm_ocr_engine

logger = logging.getLogger("labellens.api")
JSON_ENVELOPE_LIMIT = 1024 * 1024
MULTIPART_OVERHEAD_LIMIT = 64 * 1024

_HTTP_CODE_NAMES: dict[int, str] = {
    status.HTTP_400_BAD_REQUEST: "BAD_REQUEST",
    status.HTTP_401_UNAUTHORIZED: "UNAUTHORIZED",
    status.HTTP_403_FORBIDDEN: "FORBIDDEN",
    status.HTTP_404_NOT_FOUND: "NOT_FOUND",
    status.HTTP_405_METHOD_NOT_ALLOWED: "METHOD_NOT_ALLOWED",
    status.HTTP_409_CONFLICT: "CONFLICT",
    status.HTTP_413_CONTENT_TOO_LARGE: "PAYLOAD_TOO_LARGE",
    status.HTTP_415_UNSUPPORTED_MEDIA_TYPE: "UNSUPPORTED_MEDIA_TYPE",
    status.HTTP_422_UNPROCESSABLE_CONTENT: "VALIDATION_ERROR",
    status.HTTP_429_TOO_MANY_REQUESTS: "RATE_LIMITED",
    status.HTTP_503_SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
}


def create_app(settings_override: Settings | None = None) -> FastAPI:
    """Create and configure a FastAPI application instance."""
    settings = settings_override or get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        if settings.app_env != "test":
            threading.Thread(target=warm_ocr_engine, name="ocr-warmup", daemon=True).start()
        yield

    application = FastAPI(
        title="LabelLens API",
        description=(
            "Evidence-first cosmetic ingredient intelligence API. "
            "Educational use only — never a medical diagnosis or safety score."
        ),
        version=settings.app_version,
        docs_url="/docs" if settings.app_env != "production" else None,
        redoc_url="/redoc" if settings.app_env != "production" else None,
        lifespan=lifespan,
    )

    application.state.analyze_limiter = SlidingWindowRateLimiter(
        max_requests=settings.analyze_rate_limit_per_minute,
        window_seconds=60.0,
    )
    application.state.ocr_limiter = SlidingWindowRateLimiter(
        max_requests=settings.ocr_rate_limit_per_minute,
        window_seconds=60.0,
    )
    application.state.explain_limiter = SlidingWindowRateLimiter(
        max_requests=settings.explain_rate_limit_per_minute,
    )
    application.state.voice_limiter = SlidingWindowRateLimiter(
        max_requests=settings.voice_rate_limit_per_minute,
    )

    if settings_override is not None:
        application.dependency_overrides[get_settings] = lambda: settings_override
        override_repo = build_ingredient_repository(settings_override)
        application.dependency_overrides[get_ingredient_repository] = lambda: override_repo

    application.add_middleware(
        RequestBodyLimitMiddleware,
        limits={
            "/api/analyze": JSON_ENVELOPE_LIMIT,
            "/api/explain": JSON_ENVELOPE_LIMIT,
            "/api/regulatory": JSON_ENVELOPE_LIMIT,
            "/api/ocr/extract": MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_LIMIT,
            "/api/ocr/product": MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD_LIMIT,
        },
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Accept"],
    )
    production = settings.app_env == "production"
    application.add_middleware(SecurityHeadersMiddleware, production=production)

    @application.exception_handler(StarletteHTTPException)
    async def http_exception_handler(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        code = _HTTP_CODE_NAMES.get(exc.status_code, "HTTP_ERROR")
        message = exc.detail if isinstance(exc.detail, str) else "Request could not be processed."
        payload = ErrorResponse(error=ErrorBody(code=code, message=message))
        return JSONResponse(status_code=exc.status_code, content=payload.model_dump())

    @application.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        details = [
            ErrorDetail(
                field=".".join(str(part) for part in err.get("loc", [])),
                issue=err.get("msg", "Invalid value"),
            )
            for err in exc.errors()
        ]
        payload = ErrorResponse(
            error=ErrorBody(
                code="VALIDATION_ERROR",
                message="Request payload failed validation.",
                details=details,
            )
        )
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content=payload.model_dump(),
        )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.error("Unhandled server error (%s)", type(exc).__name__)
        payload = ErrorResponse(
            error=ErrorBody(
                code="INTERNAL_SERVER_ERROR",
                message="An unexpected server error occurred.",
            )
        )
        return add_security_headers(
            JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content=payload.model_dump(),
            ),
            production=production,
        )

    application.include_router(health_router)
    application.include_router(analyze_router)
    application.include_router(explain_router)
    application.include_router(ocr_router)
    application.include_router(regulatory_router)
    application.include_router(voice_router)
    return application


app = create_app()
