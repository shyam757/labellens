"""API response protections and limits applied before request parsing."""

from collections.abc import Awaitable, Callable

from starlette.datastructures import Headers
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.schemas.common import ErrorBody, ErrorResponse


def add_security_headers(response: Response, *, production: bool) -> Response:
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(self), microphone=(self), geolocation=()",
    )
    response.headers.setdefault("Content-Language", "en")
    response.headers.setdefault("Cache-Control", "no-store")
    if production:
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
        )
    return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    def __init__(self, app: ASGIApp, *, production: bool) -> None:
        super().__init__(app)
        self.production = production

    async def dispatch(
        self, request: Request, call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        return add_security_headers(await call_next(request), production=self.production)


class RequestBodyLimitMiddleware:
    """Reject oversized JSON and multipart envelopes before FastAPI parses them."""

    def __init__(self, app: ASGIApp, *, limits: dict[str, int]) -> None:
        self.app = app
        self.limits = limits

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        limit = None
        if scope["type"] == "http" and scope["method"] == "POST":
            limit = self.limits.get(scope["path"].rstrip("/"))
        if limit is None:
            await self.app(scope, receive, send)
            return

        declared_size = Headers(scope=scope).get("content-length")
        if declared_size and declared_size.isascii() and declared_size.isdecimal():
            digits = declared_size.lstrip("0") or "0"
            if len(digits) > len(str(limit)) or int(digits) > limit:
                await self.reject(scope, receive, send)
                return

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > limit:
                await self.reject(scope, receive, send)
                return
            body.extend(chunk)
            if not message.get("more_body", False):
                break

        delivered = False

        async def receive_bounded() -> Message:
            nonlocal delivered
            if delivered:
                return await receive()
            delivered = True
            message = {"type": "http.request", "body": bytes(body), "more_body": False}
            body.clear()
            return message

        await self.app(scope, receive_bounded, send)

    @staticmethod
    async def reject(scope: Scope, receive: Receive, send: Send) -> None:
        payload = ErrorResponse(error=ErrorBody(
            code="PAYLOAD_TOO_LARGE", message="The request exceeds the size limit.",
        ))
        await JSONResponse(payload.model_dump(), status_code=413)(scope, receive, send)
