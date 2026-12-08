"""Local Git-versioned JSON implementation of IngredientRepository."""

import json
import math
from collections.abc import Iterable
from functools import lru_cache
from pathlib import Path

from app.core.config import Settings, get_settings
from app.repositories.base import IngredientRepository
from app.repositories.embeddings import (
    MAX_RETRIEVED_CLAIMS,
    EmbeddingProvider,
    LocalLexicalEmbedding,
    claim_search_text,
)
from app.schemas.knowledge import (
    AmbiguousAliasEntry,
    Claim,
    EvidenceSource,
    Ingredient,
    KnowledgeBaseBundle,
    KnowledgeManifest,
)


def default_curated_data_dir() -> Path:
    """Resolve the repository's `data/curated` directory relative to this module."""
    return Path(__file__).resolve().parents[3] / "data" / "curated"


class JsonIngredientRepository(IngredientRepository):
    """Validated, read-only JSON repository serving exclusively reviewed records."""

    def __init__(
        self, data_dir: Path | None = None, embeddings: EmbeddingProvider | None = None
    ) -> None:
        self._data_dir = data_dir or default_curated_data_dir()
        self._bundle = self._load_and_validate(self._data_dir)
        self._embeddings = embeddings or LocalLexicalEmbedding()
        self._vectors: dict[str, list[float]] = {}

        self._sources_by_id: dict[str, EvidenceSource] = {
            src.id: src for src in self._bundle.sources
        }
        self._reviewed_ingredients_by_id: dict[str, Ingredient] = {
            ing.id: ing
            for ing in self._bundle.ingredients
            if ing.record_status == "reviewed"
        }
        self._reviewed_claims_by_ingredient: dict[str, list[Claim]] = {
            ing_id: [] for ing_id in self._reviewed_ingredients_by_id
        }
        for clm in self._bundle.claims:
            if (
                clm.review_status == "reviewed"
                and clm.ingredient_id in self._reviewed_ingredients_by_id
            ):
                self._reviewed_claims_by_ingredient[clm.ingredient_id].append(clm)
                ingredient = self._reviewed_ingredients_by_id[clm.ingredient_id]
                self._vectors[clm.id] = self._embeddings.embed(
                    claim_search_text(ingredient.canonical_inci, clm)
                )

        self._ambiguous_aliases: list[AmbiguousAliasEntry] = []
        for entry in self._bundle.ambiguous_aliases:
            reviewed_candidates = [
                cand_id
                for cand_id in entry.candidate_ingredient_ids
                if cand_id in self._reviewed_ingredients_by_id
            ]
            if reviewed_candidates:
                self._ambiguous_aliases.append(
                    AmbiguousAliasEntry(
                        alias=entry.alias,
                        candidate_ingredient_ids=reviewed_candidates,
                        other_plausible_inci_names=entry.other_plausible_inci_names,
                        clarification_note=entry.clarification_note,
                    )
                )

    @staticmethod
    def _load_and_validate(data_dir: Path) -> KnowledgeBaseBundle:
        manifest_path = data_dir / "manifest.json"
        sources_path = data_dir / "sources.json"
        ingredients_path = data_dir / "ingredients.json"
        claims_path = data_dir / "claims.json"
        ambiguous_path = data_dir / "ambiguous_aliases.json"

        for required_path in (manifest_path, sources_path, ingredients_path, claims_path):
            if not required_path.is_file():
                raise FileNotFoundError(
                    f"Missing required curated knowledge base file: {required_path}"
                )

        manifest_raw = json.loads(manifest_path.read_text(encoding="utf-8"))
        sources_raw = json.loads(sources_path.read_text(encoding="utf-8"))
        ingredients_raw = json.loads(ingredients_path.read_text(encoding="utf-8"))
        claims_raw = json.loads(claims_path.read_text(encoding="utf-8"))
        ambiguous_raw = (
            json.loads(ambiguous_path.read_text(encoding="utf-8"))
            if ambiguous_path.is_file()
            else []
        )

        return KnowledgeBaseBundle(
            manifest=KnowledgeManifest.model_validate(manifest_raw),
            sources=sources_raw,
            ingredients=ingredients_raw,
            claims=claims_raw,
            ambiguous_aliases=ambiguous_raw,
        )

    @property
    def bundle(self) -> KnowledgeBaseBundle:
        """Expose underlying validated bundle for offline integrity audits/tests only."""
        return self._bundle

    def get_kb_version(self) -> str:
        return self._bundle.manifest.kb_version

    def count_reviewed_ingredients(self) -> int:
        return len(self._reviewed_ingredients_by_id)

    def list_reviewed_ingredients(self) -> list[Ingredient]:
        return sorted(
            self._reviewed_ingredients_by_id.values(),
            key=lambda ing: ing.canonical_inci.lower(),
        )

    def get_reviewed_ingredient(self, ingredient_id: str) -> Ingredient | None:
        return self._reviewed_ingredients_by_id.get(ingredient_id)

    def get_reviewed_claims_for_ingredient(self, ingredient_id: str) -> list[Claim]:
        if ingredient_id not in self._reviewed_ingredients_by_id:
            return []
        return list(self._reviewed_claims_by_ingredient.get(ingredient_id, []))

    def get_sources_by_ids(self, source_ids: Iterable[str]) -> dict[str, EvidenceSource]:
        return {
            src_id: self._sources_by_id[src_id]
            for src_id in source_ids
            if src_id in self._sources_by_id
        }

    def list_ambiguous_aliases(self) -> list[AmbiguousAliasEntry]:
        return list(self._ambiguous_aliases)

    def retrieve_evidence(
        self, ingredient_ids: list[str], routes: list[str], query: str, limit: int,
        *, eligible_ids: list[str] | None = None,
    ) -> list[Claim]:
        if not ingredient_ids or not routes or limit < 1:
            return []
        query_vector = self._embeddings.embed(query)
        eligible = set(eligible_ids) if eligible_ids is not None else None
        candidates = (
            claim for ingredient_id in set(ingredient_ids)
            for claim in self.get_reviewed_claims_for_ingredient(ingredient_id)
            if claim.exposure_route in routes and (eligible is None or claim.id in eligible)
        )
        ranked = sorted(candidates, key=lambda c: (-math.sumprod(
            query_vector, self._vectors[c.id]
        ), c.id))
        return ranked[:min(limit, MAX_RETRIEVED_CLAIMS)]


@lru_cache
def get_ingredient_repository() -> IngredientRepository:
    """FastAPI dependency returning the cached IngredientRepository singleton."""
    return build_ingredient_repository(get_settings())


def build_ingredient_repository(settings: Settings) -> IngredientRepository:
    """Create the configured adapter for this application."""
    if settings.repository_backend == "postgres":
        from app.repositories.postgres_repo import PostgresIngredientRepository

        if not settings.database_url:
            raise ValueError("DATABASE_URL is required for the PostgreSQL repository.")
        return PostgresIngredientRepository(settings.database_url.get_secret_value())
    custom_dir = Path(settings.curated_data_dir) if settings.curated_data_dir else None
    return JsonIngredientRepository(data_dir=custom_dir)
