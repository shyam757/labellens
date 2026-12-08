"""Verify identical retrieval boundaries on the seed and a published PostgreSQL database."""

import os

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.repositories.json_repo import JsonIngredientRepository, build_ingredient_repository


@pytest.fixture(params=["json", "postgres"])
def settings(request):
    dsn = os.getenv("LABELLENS_TEST_DATABASE_URL")
    if request.param == "postgres" and not dsn:
        pytest.skip("Set LABELLENS_TEST_DATABASE_URL to a database seeded with the current KB")
    return Settings(repository_backend=request.param, database_url=dsn, llm_provider="disabled")


def test_only_matched_ingredients_and_eligible_routes_can_supply_citations(settings):
    repo = build_ingredient_repository(settings)
    ids = ["ing_zinc_oxide", "ing_aqua"]
    topical = repo.retrieve_evidence(ids, ["topical"], "zinc oxide sunscreen cream", 10)
    assert topical
    assert all(c.ingredient_id in ids and c.exposure_route == "topical" for c in topical)
    assert all(c.review_status == "reviewed" for c in topical)
    source_ids = {c.source_id for c in topical}
    assert source_ids == set(repo.get_sources_by_ids(source_ids))
    selected = repo.retrieve_evidence(ids, ["topical"], "zinc", 1, eligible_ids=[topical[-1].id])
    assert selected == [topical[-1]]
    assert repo.retrieve_evidence(ids, ["oral"], "cream", 4) == []
    assert repo.retrieve_evidence(["ing_missing"], ["topical"], "aqua", 1) == []


def test_live_repository_serves_same_snapshot_and_citations_as_json(settings):
    repo = build_ingredient_repository(settings)
    seed = JsonIngredientRepository()
    assert repo.get_kb_version() == seed.get_kb_version()
    assert repo.list_reviewed_ingredients() == seed.list_reviewed_ingredients()
    assert repo.list_ambiguous_aliases() == seed.list_ambiguous_aliases()
    client = TestClient(create_app(settings))
    analysis = {"ingredients_text": "Shea Butter, Polysorbate, Xanthan Gum, MadeUpXYZ"}
    analyzed = client.post("/api/analyze", json=analysis).json()
    assert analyzed["coverage_summary"]["ambiguous_matches"] == 1
    assert analyzed["coverage_summary"]["unknown_entries"] == 1
    response = client.post("/api/explain", json={
        "analysis": analysis, "ingredient_id": "ing_xanthan_gum", "question": "What does it do?",
        "knowledge_base_version": analyzed["knowledge_base_version"],
    })
    assert response.status_code == 200
    bullet, = response.json()["bullets"]
    claim, = seed.retrieve_evidence(["ing_xanthan_gum"], ["topical"], "function", 1,
                                    eligible_ids=[bullet["claim_id"]])
    assert bullet["text"] == claim.plain_statement
    assert bullet["source_ids"] == [claim.source_id]
    assert claim.source_id in analyzed["sources"]
