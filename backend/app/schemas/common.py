"""Shared API error envelope schemas."""

from pydantic import BaseModel, Field


class ErrorDetail(BaseModel):
    """Field-level validation or domain issue."""

    field: str | None = Field(default=None, description="Input field path if applicable")
    issue: str = Field(description="Human-readable explanation of the issue")


class ErrorBody(BaseModel):
    """Structured error payload that never exposes internal stack traces."""

    code: str = Field(description="Stable machine-readable error code")
    message: str = Field(description="Safe human-readable summary")
    details: list[ErrorDetail] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    """Top-level standard error response envelope."""

    error: ErrorBody
