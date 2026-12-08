"""Apply the Phase 4 migration and atomically publish a validated curated snapshot."""

import json
from pathlib import Path

from app.core.config import get_settings
from app.repositories.embeddings import LocalLexicalEmbedding, claim_search_text
from app.repositories.json_repo import JsonIngredientRepository
from app.repositories.postgres_repo import connect_database


def seed_database(database_url: str, curated_dir: Path | None = None) -> str:
    repository = JsonIngredientRepository(curated_dir)
    migration = Path(__file__).resolve().parents[2] / "migrations" / "001_reviewed_evidence.sql"
    embeddings = LocalLexicalEmbedding()
    with connect_database(database_url) as connection, connection.cursor() as cursor:
        # Serialize competing imports, including first-time schema creation.
        cursor.execute("SELECT pg_advisory_xact_lock(189774922, 1)")
        cursor.execute(migration.read_text(encoding="utf-8"))
        # MVCC readers see the prior publication until the whole replacement commits.
        cursor.execute("DELETE FROM labellens.evidence_chunks")
        cursor.execute("DELETE FROM labellens.ingredients")
        cursor.execute("DELETE FROM labellens.sources")
        cursor.execute("DELETE FROM labellens.aliases")
        cursor.executemany(
            "INSERT INTO labellens.sources(payload) VALUES (%s::jsonb)",
            [(s.model_dump_json(),) for s in repository.bundle.sources],
        )
        ingredients = repository.list_reviewed_ingredients()
        cursor.executemany(
            "INSERT INTO labellens.ingredients(payload) VALUES (%s::jsonb)",
            [(i.model_dump_json(),) for i in ingredients],
        )
        chunks = []
        for ingredient in ingredients:
            claims = repository.get_reviewed_claims_for_ingredient(ingredient.id)
            for position, claim in enumerate(claims):
                vector = embeddings.embed(claim_search_text(ingredient.canonical_inci, claim))
                chunks.append((claim.model_dump_json(), json.dumps(vector), position))
        cursor.executemany(
            "INSERT INTO labellens.evidence_chunks(payload, embedding, position) "
            "VALUES (%s::jsonb, %s::vector, %s)", chunks,
        )
        cursor.executemany(
            "INSERT INTO labellens.aliases(payload, position) VALUES (%s::jsonb, %s)",
            [(a.model_dump_json(), index) for index, a in enumerate(
                repository.list_ambiguous_aliases()
            )],
        )
        version = repository.get_kb_version()
        cursor.execute(
            "INSERT INTO labellens.manifest(kb_version) VALUES (%s) ON CONFLICT (singleton) "
            "DO UPDATE SET kb_version = EXCLUDED.kb_version", (version,),
        )
    return version


if __name__ == "__main__":
    settings = get_settings()
    if not settings.database_url:
        raise SystemExit("Set DATABASE_URL in the backend environment before importing.")
    data_dir = Path(settings.curated_data_dir) if settings.curated_data_dir else None
    imported = seed_database(settings.database_url.get_secret_value(), data_dir)
    print(f"Imported reviewed LabelLens knowledge base {imported}.")
