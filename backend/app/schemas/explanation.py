"""Bounded inputs and citation-bearing output for an on-demand label explanation."""

from typing import Literal

from pydantic import Field

from app.schemas.analyze import AnalyzeRequest, StrictApiSchema


class ExplainRequest(StrictApiSchema):
    analysis: AnalyzeRequest
    ingredient_id: str | None = Field(default=None, pattern=r"^ing_[a-z0-9_]+$", max_length=150)
    question: str | None = Field(default=None, min_length=1, max_length=300)
    knowledge_base_version: str | None = Field(default=None, min_length=1, max_length=60)


class GroundedBullet(StrictApiSchema):
    claim_id: str = Field(pattern=r"^clm_[a-z0-9_]+$")
    text: str = Field(min_length=1, max_length=1200)
    source_ids: list[str] = Field(min_length=1, max_length=1)
    limitations: str = Field(min_length=1, max_length=800)
    exposure_context: str = Field(min_length=1, max_length=500)


class GroundedSummary(StrictApiSchema):
    mode: Literal["curated", "ai", "insufficient", "abstained"]
    bullets: list[GroundedBullet] = Field(default_factory=list, max_length=8)
    message: str
