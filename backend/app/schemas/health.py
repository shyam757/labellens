"""Health check endpoint schemas."""

from typing import Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Service liveness and non-sensitive build and knowledge-base metadata."""

    status: Literal["ok"] = Field(default="ok", description="Service health indicator")
    service: str = Field(description="Service identifier")
    version: str = Field(description="Application semantic version")
    environment: Literal["development", "test", "production"] = Field(
        description="Current runtime environment"
    )
    knowledge_base_version: str = Field(
        description="Loaded curated knowledge base semantic version"
    )
    reviewed_ingredient_count: int = Field(
        ge=0,
        description="Number of reviewed cosmetic ingredient records available for lookup",
    )
