"""Validate claim-to-source selections. Only curated records supply display text."""

import json

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.knowledge import Claim

MAX_BULLETS = 4


class ClaimSelection(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    claim_id: str
    source_ids: list[str] = Field(min_length=1, max_length=1)


class SelectionEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    bullets: list[ClaimSelection] = Field(min_length=1, max_length=MAX_BULLETS)


def _unique_keys(pairs: list[tuple]) -> dict:
    fields = dict(pairs)
    if len(fields) != len(pairs):
        raise ValueError("Duplicate JSON keys")
    return fields


def validate_citations(output: str, claims: list[Claim]) -> list[Claim]:
    """Reject the entire selection if one bullet fails provenance or schema checks."""
    if not isinstance(output, str) or len(output) > 16_384:
        raise ValueError("Invalid selection body")
    envelope = SelectionEnvelope.model_validate(json.loads(output, object_pairs_hook=_unique_keys))
    available = {claim.id: claim for claim in claims if claim.review_status == "reviewed"}
    selected = []
    for bullet in envelope.bullets:
        claim = available.pop(bullet.claim_id, None)
        if claim is None or bullet.source_ids != [claim.source_id]:
            raise ValueError("Selection does not match a unique retrieved claim and its source")
        selected.append(claim)
    return selected
