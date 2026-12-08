"""Abstract repository protocol for ingredient knowledge retrieval."""

from collections.abc import Iterable
from typing import Protocol

from app.schemas.knowledge import (
    AmbiguousAliasEntry,
    Claim,
    EvidenceSource,
    Ingredient,
)


class IngredientRepository(Protocol):
    """Storage-agnostic interface for serving reviewed cosmetic ingredient records.

    All public lookup methods MUST return only `"reviewed"` ingredients and claims.
    `"draft"`, `"needs_update"`, and `"deprecated"` records are withheld from verified lookups.
    """

    def get_kb_version(self) -> str:
        """Return semantic version of the loaded curated knowledge base."""
        ...

    def count_reviewed_ingredients(self) -> int:
        """Return count of ingredients with record_status == 'reviewed'."""
        ...

    def list_reviewed_ingredients(self) -> list[Ingredient]:
        """Return all reviewed ingredients ordered deterministically by canonical INCI."""
        ...

    def get_reviewed_ingredient(self, ingredient_id: str) -> Ingredient | None:
        """Return a reviewed ingredient by stable ID, or None if missing or unreviewed."""
        ...

    def get_reviewed_claims_for_ingredient(self, ingredient_id: str) -> list[Claim]:
        """Return reviewed claims belonging to a reviewed ingredient."""
        ...

    def get_sources_by_ids(self, source_ids: Iterable[str]) -> dict[str, EvidenceSource]:
        """Return verified EvidenceSource records keyed by source ID."""
        ...

    def retrieve_evidence(
        self, ingredient_ids: list[str], routes: list[str], query: str, limit: int,
        *, eligible_ids: list[str] | None = None,
    ) -> list[Claim]:
        """Rank reviewed claims for the requested reviewed ingredient IDs and routes."""
        ...

    def list_ambiguous_aliases(self) -> list[AmbiguousAliasEntry]:
        """Return ambiguous alias entries whose candidate list includes reviewed ingredients."""
        ...
