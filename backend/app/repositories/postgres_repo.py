"""Read-only PostgreSQL repository backed by curated records and pgvector."""

import json
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from typing import Any, LiteralString

from app.repositories.embeddings import (
    MAX_RETRIEVED_CLAIMS,
    EmbeddingProvider,
    LocalLexicalEmbedding,
)
from app.schemas.knowledge import AmbiguousAliasEntry, Claim, EvidenceSource, Ingredient


def connect_database(url: str):
    try:
        import psycopg
    except ImportError as exc:
        raise RuntimeError("Install the PostgreSQL extra using uv sync --extra postgres.") from exc
    return psycopg.connect(url, connect_timeout=5, prepare_threshold=None)


class PostgresIngredientRepository:
    def __init__(self, database_url: str, embeddings: EmbeddingProvider | None = None):
        self._url = database_url
        self._embeddings = embeddings or LocalLexicalEmbedding()
        self._connection = None

    @contextmanager
    def snapshot(self) -> Iterator["PostgresIngredientRepository"]:
        """Read one published KB version throughout an API request."""
        with connect_database(self._url) as connection:
            connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            connection.execute("SET LOCAL search_path TO pg_catalog, extensions, public")
            connection.execute("SET LOCAL statement_timeout TO '5s'")
            reader = PostgresIngredientRepository(self._url, self._embeddings)
            reader._connection = connection
            yield reader

    def _values(self, sql: LiteralString, params: tuple = ()) -> list[Any]:
        if self._connection is None:
            with self.snapshot() as reader:
                return reader._values(sql, params)
        return [row[0] for row in self._connection.execute(sql, params)]

    def get_kb_version(self) -> str:
        values = self._values("SELECT kb_version FROM labellens.manifest WHERE singleton")
        if not values:
            raise RuntimeError("Seed the PostgreSQL repository before starting the API.")
        return values[0]

    def count_reviewed_ingredients(self) -> int:
        return self._values("SELECT count(*) FROM labellens.ingredients")[0]

    def list_reviewed_ingredients(self) -> list[Ingredient]:
        rows = self._values("SELECT payload FROM labellens.ingredients")
        return sorted(map(Ingredient.model_validate, rows), key=lambda i: i.canonical_inci.lower())

    def get_reviewed_ingredient(self, ingredient_id: str) -> Ingredient | None:
        rows = self._values(
            "SELECT payload FROM labellens.ingredients WHERE id = %s", (ingredient_id,)
        )
        return Ingredient.model_validate(rows[0]) if rows else None

    def get_reviewed_claims_for_ingredient(self, ingredient_id: str) -> list[Claim]:
        rows = self._values(
            "SELECT payload FROM labellens.evidence_chunks WHERE ingredient_id = %s "
            "ORDER BY position", (ingredient_id,),
        )
        return [Claim.model_validate(row) for row in rows]

    def get_sources_by_ids(self, source_ids: Iterable[str]) -> dict[str, EvidenceSource]:
        rows = self._values(
            "SELECT payload FROM labellens.sources WHERE id = ANY(%s)", (list(source_ids),)
        )
        sources = map(EvidenceSource.model_validate, rows)
        return {source.id: source for source in sources}

    def list_ambiguous_aliases(self) -> list[AmbiguousAliasEntry]:
        rows = self._values("SELECT payload FROM labellens.aliases ORDER BY position")
        return [AmbiguousAliasEntry.model_validate(row) for row in rows]

    def retrieve_evidence(
        self, ingredient_ids: list[str], routes: list[str], query: str, limit: int,
        *, eligible_ids: list[str] | None = None,
    ) -> list[Claim]:
        if not ingredient_ids or not routes or limit < 1:
            return []
        vector = self._embeddings.embed(query)
        rows = self._values(
            """SELECT c.payload FROM labellens.evidence_chunks c
               JOIN labellens.ingredients i ON i.id = c.ingredient_id
               WHERE i.id = ANY(%s) AND i.payload->>'record_status' = 'reviewed'
               AND c.payload->>'review_status' = 'reviewed'
               AND c.payload->>'exposure_route' = ANY(%s)
               AND (%s::text[] IS NULL OR c.id = ANY(%s::text[]))
               ORDER BY c.embedding <#> %s::vector, c.id LIMIT %s""",
            (ingredient_ids, routes, eligible_ids, eligible_ids, json.dumps(vector),
             min(limit, MAX_RETRIEVED_CLAIMS)),
        )
        return [Claim.model_validate(row) for row in rows]
