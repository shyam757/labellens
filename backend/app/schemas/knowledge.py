"""Strict Pydantic v2 domain models for the curated ingredient knowledge base.

Scientific integrity rules enforced mechanically at validation time:
- Zero composite safety/toxicity score fields (`extra="forbid"` rejects any unmodeled fields).
- Every factual claim requires a verified `source_id`, `supporting_passage`, `exposure_route`,
  `evidence_strength`, `evidence_rationale`, and `limitations`.
- Hazard, exposure-specific risk context, benefits, functions, and uncertainty are distinct.
- Referential integrity and zero silent alias collisions are verified across the full bundle.
"""

import re
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

SourceType = Literal[
    "regulatory_opinion",
    "safety_assessment",
    "chemical_database",
    "peer_reviewed_review",
    "primary_study",
    "regulatory_database",
]

RecordStatus = Literal["draft", "reviewed", "needs_update", "deprecated"]
ReviewStatus = Literal["draft", "reviewed"]

CosmeticFunction = Literal[
    "solvent",
    "humectant",
    "skin_conditioning",
    "emulsifier",
    "surfactant",
    "preservative",
    "antioxidant",
    "uv_filter",
    "colorant",
    "emollient",
    "skin_protectant",
    "viscosity_controlling",
    "buffering",
    "chelating",
    "exfoliant",
    "fragrance",
]

ClaimCategory = Literal[
    "function",
    "benefit",
    "hazard",
    "exposure_risk_context",
    "conflicting_finding",
    "uncertainty",
]

ExposureRoute = Literal[
    "topical",
    "oral",
    "inhalation",
    "ocular",
    "systemic",
    "not_applicable",
]

EvidenceStrength = Literal[
    "strong",
    "moderate",
    "limited",
    "insufficient",
    "not_applicable",
]

_PUBLISHED_DATE_RE = re.compile(r"^\d{4}(-\d{2}-\d{2})?$")
_CAS_RE = re.compile(r"^\d{2,7}-\d{2}-\d$")
_GRADED_CLAIM_CATEGORIES: frozenset[str] = frozenset(
    {"benefit", "hazard", "exposure_risk_context", "conflicting_finding"}
)


def normalize_lookup_key(raw: str) -> str:
    """Normalize an ingredient name or alias for deterministic collision checks."""
    collapsed = " ".join(raw.strip().lower().split())
    return collapsed


class StrictDomainModel(BaseModel):
    """Base model forbidding unexpected fields (e.g., safety_score) and trimming whitespace."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class EvidenceSource(StrictDomainModel):
    """Authoritative scientific, chemical, or regulatory source record."""

    id: str = Field(pattern=r"^src_[a-z0-9_]+$")
    title: str = Field(min_length=5, max_length=800)
    authors_or_org: str = Field(min_length=2, max_length=300)
    source_type: SourceType
    url_or_doi: str = Field(min_length=8, max_length=500)
    published_date: str = Field(description="ISO date YYYY-MM-DD or publication year YYYY")
    accessed_date: date
    license_or_usage_rights: str = Field(min_length=5, max_length=300)

    @field_validator("url_or_doi")
    @classmethod
    def validate_url_or_doi(cls, value: str) -> str:
        if value.startswith("https://") and len(value) > len("https://a.co"):
            return value
        if value.startswith("10.") and "/" in value:
            return value
        raise ValueError(
            "url_or_doi must be a verified https:// URL or a DOI starting with '10.'."
        )

    @field_validator("published_date")
    @classmethod
    def validate_published_date(cls, value: str) -> str:
        if not _PUBLISHED_DATE_RE.match(value):
            raise ValueError("published_date must match 'YYYY' or 'YYYY-MM-DD'.")
        return value


class ChemicalIdentifiers(StrictDomainModel):
    """Optional verified external chemical/regulatory identifiers (null when unverified/mixture)."""

    cas_number: str | None = None
    ec_number: str | None = None
    pubchem_cid: str | None = Field(default=None, pattern=r"^\d+$")
    cosing_note: str | None = Field(default=None, max_length=300)

    @field_validator("cas_number")
    @classmethod
    def validate_cas_number(cls, value: str | None) -> str | None:
        if value is not None and not _CAS_RE.match(value):
            raise ValueError(f"Invalid CAS registry number format: {value!r}")
        return value


class Ingredient(StrictDomainModel):
    """Curated cosmetic ingredient identity and formulation summary."""

    id: str = Field(pattern=r"^ing_[a-z0-9_]+$")
    canonical_inci: str = Field(min_length=2, max_length=200)
    synonyms: list[str] = Field(default_factory=list)
    identifiers: ChemicalIdentifiers = Field(default_factory=ChemicalIdentifiers)
    functions: list[CosmeticFunction] = Field(min_length=1)
    plain_summary: str = Field(min_length=20, max_length=1200)
    record_status: RecordStatus
    version: str = Field(pattern=r"^\d+\.\d+\.\d+$")
    last_reviewed_at: date | None = None

    @model_validator(mode="after")
    def validate_synonyms_and_review_date(self) -> "Ingredient":
        canonical_key = normalize_lookup_key(self.canonical_inci)
        seen_synonyms: set[str] = set()
        for syn in self.synonyms:
            if len(syn) < 2:
                raise ValueError(f"Synonym {syn!r} in {self.id} is too short.")
            syn_key = normalize_lookup_key(syn)
            if syn_key == canonical_key:
                raise ValueError(
                    f"Ingredient {self.id} lists canonical_inci {syn!r} inside synonyms."
                )
            if syn_key in seen_synonyms:
                raise ValueError(f"Duplicate synonym {syn!r} in ingredient {self.id}.")
            seen_synonyms.add(syn_key)

        if len(set(self.functions)) != len(self.functions):
            raise ValueError(f"Duplicate function entries in ingredient {self.id}.")

        if self.record_status == "reviewed" and self.last_reviewed_at is None:
            raise ValueError(f"Reviewed ingredient {self.id} requires last_reviewed_at.")
        if self.record_status == "draft" and self.last_reviewed_at is not None:
            raise ValueError(f"Draft ingredient {self.id} must not set last_reviewed_at.")
        return self


class Claim(StrictDomainModel):
    """Atomic, source-linked scientific statement with route, evidence grade, and limitations."""

    id: str = Field(pattern=r"^clm_[a-z0-9_]+$")
    ingredient_id: str = Field(pattern=r"^ing_[a-z0-9_]+$")
    source_id: str = Field(pattern=r"^src_[a-z0-9_]+$")
    claim_category: ClaimCategory
    statement: str = Field(min_length=15, max_length=1200)
    plain_statement: str | None = Field(default=None, min_length=15, max_length=1200)
    supporting_passage: str = Field(min_length=15, max_length=1500)
    exposure_route: ExposureRoute
    exposure_context: str = Field(min_length=5, max_length=500)
    evidence_strength: EvidenceStrength
    evidence_rationale: str = Field(min_length=10, max_length=800)
    limitations: str = Field(min_length=10, max_length=800)
    review_status: ReviewStatus
    reviewed_at: date | None = None

    @model_validator(mode="after")
    def validate_claim_integrity(self) -> "Claim":
        if self.review_status == "reviewed":
            if self.reviewed_at is None:
                raise ValueError(f"Reviewed claim {self.id} requires reviewed_at.")
            if (
                self.claim_category in _GRADED_CLAIM_CATEGORIES
                and self.evidence_strength == "not_applicable"
            ):
                raise ValueError(
                    f"Reviewed {self.claim_category} claim {self.id} must assign an explicit "
                    "evidence_strength grade (strong, moderate, limited, or insufficient)."
                )
        else:
            if self.reviewed_at is not None:
                raise ValueError(f"Draft claim {self.id} must not set reviewed_at.")
        return self


class AmbiguousAliasEntry(StrictDomainModel):
    """Informal or umbrella label name requiring explicit user confirmation before resolution."""

    alias: str = Field(min_length=2, max_length=200)
    candidate_ingredient_ids: list[str] = Field(min_length=1)
    other_plausible_inci_names: list[str] = Field(default_factory=list)
    clarification_note: str = Field(min_length=15, max_length=600)


class KnowledgeManifest(StrictDomainModel):
    """Version metadata for the curated knowledge base."""

    kb_version: str = Field(pattern=r"^\d+\.\d+\.\d+(-[a-z0-9.]+)?$")
    updated_at: date
    description: str = Field(min_length=10, max_length=500)


class KnowledgeBaseBundle(StrictDomainModel):
    """Complete curated dataset validated for cross-entity referential integrity."""

    manifest: KnowledgeManifest
    sources: list[EvidenceSource]
    ingredients: list[Ingredient]
    claims: list[Claim]
    ambiguous_aliases: list[AmbiguousAliasEntry] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_referential_and_alias_integrity(self) -> "KnowledgeBaseBundle":
        source_ids: set[str] = set()
        for src in self.sources:
            if src.id in source_ids:
                raise ValueError(f"Duplicate EvidenceSource id: {src.id}")
            source_ids.add(src.id)

        ingredient_by_id: dict[str, Ingredient] = {}
        unambiguous_lookup: dict[str, str] = {}

        for ing in self.ingredients:
            if ing.id in ingredient_by_id:
                raise ValueError(f"Duplicate Ingredient id: {ing.id}")
            ingredient_by_id[ing.id] = ing

            for name in [ing.canonical_inci, *ing.synonyms]:
                key = normalize_lookup_key(name)
                existing_owner = unambiguous_lookup.get(key)
                if existing_owner is not None and existing_owner != ing.id:
                    raise ValueError(
                        f"Silent alias collision on {name!r} between {existing_owner} and "
                        f"{ing.id}. Move shared umbrella names to ambiguous_aliases instead."
                    )
                unambiguous_lookup[key] = ing.id

        claim_ids: set[str] = set()
        reviewed_claim_counts: dict[str, int] = {ing_id: 0 for ing_id in ingredient_by_id}

        for clm in self.claims:
            if clm.id in claim_ids:
                raise ValueError(f"Duplicate Claim id: {clm.id}")
            claim_ids.add(clm.id)

            if clm.ingredient_id not in ingredient_by_id:
                raise ValueError(
                    f"Claim {clm.id} references unknown ingredient_id {clm.ingredient_id!r}."
                )
            if clm.source_id not in source_ids:
                raise ValueError(
                    f"Claim {clm.id} references unknown source_id {clm.source_id!r}."
                )
            if clm.review_status == "reviewed":
                reviewed_claim_counts[clm.ingredient_id] += 1

        for ing in self.ingredients:
            if ing.record_status == "reviewed" and reviewed_claim_counts[ing.id] == 0:
                raise ValueError(
                    f"Reviewed ingredient {ing.id} must have at least one reviewed claim."
                )

        seen_ambiguous: set[str] = set()
        for entry in self.ambiguous_aliases:
            alias_key = normalize_lookup_key(entry.alias)
            if alias_key in seen_ambiguous:
                raise ValueError(f"Duplicate ambiguous alias entry: {entry.alias!r}")
            seen_ambiguous.add(alias_key)

            if alias_key in unambiguous_lookup:
                raise ValueError(
                    f"Ambiguous alias {entry.alias!r} collides with an exact canonical/synonym "
                    f"on {unambiguous_lookup[alias_key]}."
                )

            total_candidates = len(entry.candidate_ingredient_ids) + len(
                entry.other_plausible_inci_names
            )
            if total_candidates < 2:
                raise ValueError(
                    f"Ambiguous alias {entry.alias!r} must specify at least 2 plausible candidates."
                )

            for cand_id in entry.candidate_ingredient_ids:
                if cand_id not in ingredient_by_id:
                    raise ValueError(
                        f"Ambiguous alias {entry.alias!r} references missing "
                        f"ingredient {cand_id!r}."
                    )

        return self
