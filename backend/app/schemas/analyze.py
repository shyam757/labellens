"""Request and response schemas for deterministic ingredient list analysis.

Enforces security limits (max text length, max entry count, `extra="forbid"`) and
scientific-integrity rules (no composite product safety score or verdict fields).
"""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.knowledge import (
    ChemicalIdentifiers,
    ClaimCategory,
    CosmeticFunction,
    EvidenceSource,
    EvidenceStrength,
    ExposureRoute,
    normalize_lookup_key,
)

MAX_INGREDIENTS_TEXT_LENGTH = 10_000
MAX_PARSED_ENTRIES = 200

ProductCategory = Literal["sunscreen", "skincare"]
ProductForm = Literal["cream", "lotion", "gel", "serum", "cleanser", "spray", "stick", "powder"]
MatchStatus = Literal["exact_match", "synonym_match", "ambiguous", "unknown"]
ClaimContextStatus = Literal[
    "matching_context", "general", "different_route", "different_application",
    "different_form", "different_category", "in_vitro",
]


class StrictApiSchema(BaseModel):
    """Base schema rejecting unexpected properties."""

    model_config = ConfigDict(extra="forbid")


class ProductContext(StrictApiSchema):
    """User-supplied product category and exposure context."""

    category: ProductCategory = Field(default="skincare")
    leave_on: bool = Field(default=True, description="True for leave-on, False for rinse-off")
    product_form: ProductForm = Field(default="cream")
    known_concentrations: dict[Annotated[str, Field(max_length=200)], float] = Field(
        default_factory=dict,
        description="Optional user-supplied percentage w/w keyed by normalized ingredient name",
    )

    @field_validator("known_concentrations")
    @classmethod
    def validate_concentrations(cls, value: dict[str, float]) -> dict[str, float]:
        if len(value) > MAX_PARSED_ENTRIES:
            raise ValueError(f"known_concentrations cannot exceed {MAX_PARSED_ENTRIES} items.")
        cleaned: dict[str, float] = {}
        for key, pct in value.items():
            norm_key = normalize_lookup_key(key)
            if not norm_key:
                raise ValueError("known_concentrations keys must be non-empty.")
            if not (0.0 < pct <= 100.0):
                raise ValueError(
                    f"Concentration for {key!r} must be between 0 (exclusive) and 100."
                )
            if norm_key in cleaned and cleaned[norm_key] != pct:
                raise ValueError("Use one concentration per ingredient name.")
            cleaned[norm_key] = pct
        return cleaned


class AnalyzeRequest(StrictApiSchema):
    """Validated payload for `POST /api/analyze`."""

    ingredients_text: str = Field(
        min_length=1,
        max_length=MAX_INGREDIENTS_TEXT_LENGTH,
        description="Raw pasted ingredient list from product packaging",
    )
    product_context: ProductContext = Field(default_factory=ProductContext)
    confirmed_resolutions: dict[str, str] = Field(
        default_factory=dict,
        description=(
            "Optional user-confirmed disambiguations mapping normalized_text to an "
            "ingredient_id (e.g. 'ing_tocopherol') or '__unknown__' to keep unmatched."
        ),
    )

    @field_validator("ingredients_text")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Ingredient list must contain at least one ingredient name.")
        return value

    @field_validator("confirmed_resolutions")
    @classmethod
    def validate_confirmed_resolutions(cls, value: dict[str, str]) -> dict[str, str]:
        if len(value) > MAX_PARSED_ENTRIES:
            raise ValueError(f"confirmed_resolutions cannot exceed {MAX_PARSED_ENTRIES} items.")
        cleaned: dict[str, str] = {}
        for raw_key, target_id in value.items():
            norm_key = " ".join(raw_key.strip().lower().split())
            target = target_id.strip()
            if not norm_key or not target:
                continue
            if target != "__unknown__" and not target.startswith("ing_"):
                raise ValueError(
                    f"Invalid resolution target {target!r}; expected 'ing_*' or '__unknown__'."
                )
            cleaned[norm_key] = target
        return cleaned


class ResolvedIngredientSummary(StrictApiSchema):
    """Curated canonical ingredient metadata attached to a matched entry."""

    id: str
    canonical_inci: str
    synonyms: list[str]
    identifiers: ChemicalIdentifiers
    functions: list[CosmeticFunction]
    plain_summary: str
    version: str


class AmbiguousCandidate(StrictApiSchema):
    """Candidate presented to the user when an input token is ambiguous or a close typo."""

    ingredient_id: str | None = Field(
        default=None,
        description="Curated ingredient ID if selectable in KB, or None for unmodeled INCI note",
    )
    canonical_inci: str
    reason: str


class AnalyzedClaim(StrictApiSchema):
    """Claim-linked scientific statement returned for a resolved ingredient."""

    id: str
    source_id: str
    claim_category: ClaimCategory
    statement: str
    supporting_passage: str
    exposure_route: ExposureRoute
    exposure_context: str
    evidence_strength: EvidenceStrength
    evidence_rationale: str
    limitations: str
    context_status: ClaimContextStatus
    applies_directly_to_context: bool = Field(
        description="True for eligible evidence without a known context mismatch.",
    )


class AnalyzedEntry(StrictApiSchema):
    """Per-token analysis result preserving original order and text."""

    position: int = Field(ge=1)
    original_text: str
    normalized_text: str
    detected_nano_qualifier: bool = False
    is_duplicate: bool = False
    first_occurrence_position: int | None = None
    match_status: MatchStatus
    matched_via: str | None = Field(
        default=None,
        description="Explanation of match path (e.g. canonical INCI, synonym, user confirmation)",
    )
    user_confirmed: bool = False
    canonical_ingredient: ResolvedIngredientSummary | None = None
    ambiguous_candidates: list[AmbiguousCandidate] = Field(default_factory=list)
    clarification_note: str | None = None
    claims: list[AnalyzedClaim] = Field(default_factory=list)
    uncertainty_notes: list[str] = Field(default_factory=list)


class CoverageSummary(StrictApiSchema):
    """Transparent coverage counts — replaces misleading composite safety scores."""

    total_entries: int = Field(ge=0)
    unique_entries: int = Field(ge=0)
    recognized_entries: int = Field(ge=0, description="exact_matches + synonym_matches")
    exact_matches: int = Field(ge=0)
    synonym_matches: int = Field(ge=0)
    ambiguous_matches: int = Field(ge=0)
    unknown_entries: int = Field(ge=0)
    duplicates_detected: int = Field(ge=0)


class AnalyzeResponse(StrictApiSchema):
    """Top-level response for `POST /api/analyze`."""

    analysis_id: UUID
    knowledge_base_version: str
    reviewed_ingredient_count: int
    product_context: ProductContext
    coverage_summary: CoverageSummary
    global_limitations: list[str]
    entries: list[AnalyzedEntry]
    sources: dict[str, EvidenceSource]
