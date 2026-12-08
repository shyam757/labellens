"""Phase 5 coverage for applicability, concentration and conflicting evidence."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.repositories.json_repo import JsonIngredientRepository, get_ingredient_repository


@pytest.fixture
def app():
    return create_app(Settings(app_env="test", repository_backend="json", llm_provider="disabled"))


def analyze(app, ingredients, **context):
    response = TestClient(app).post("/api/analyze", json={
        "ingredients_text": ingredients, "product_context": context,
    })
    assert response.status_code == 200
    return response.json()["entries"][0]


@pytest.mark.parametrize("form", ["spray", "powder"])
def test_mineral_evidence_depends_on_form(app, form):
    entry = analyze(app, "Zinc Oxide", category="sunscreen", product_form=form)
    assert entry["claims"][0]["exposure_route"] == "inhalation"
    assert entry["claims"][0]["applies_directly_to_context"]
    by_id = {claim["id"]: claim for claim in entry["claims"]}
    dermal = by_id["clm_zinc_oxide_exposure_01"]
    assert dermal["context_status"] == "different_form"
    assert not dermal["applies_directly_to_context"]
    assert any("lung exposure" in note for note in entry["uncertainty_notes"])


def test_contact_time_and_category_change_applicability(app):
    rinse_off = analyze(app, "Niacinamide", product_form="cleanser", leave_on=False)
    assert rinse_off["claims"][0]["applies_directly_to_context"]
    assert rinse_off["claims"][-1]["context_status"] == "different_application"
    avobenzone = analyze(app, "Avobenzone", category="skincare")
    assert any(claim["context_status"] == "different_category" for claim in avobenzone["claims"])


def test_summary_shares_applicability_with_ingredient_cards(app):
    client = TestClient(app)
    for form, excluded_route in [("cream", "inhalation"), ("spray", "topical")]:
        request = {"ingredients_text": "Zinc Oxide", "product_context": {
            "product_form": form, "category": "sunscreen",
        }}
        entry = analyze(app, "Zinc Oxide", **request["product_context"])
        result = client.post("/api/explain", json={"analysis": request}).json()
        excluded = {c["id"] for c in entry["claims"] if c["exposure_route"] == excluded_route}
        assert result["bullets"]
        assert excluded.isdisjoint(b["claim_id"] for b in result["bullets"])


def test_concentration_is_optional_and_accepts_verified_names(app):
    missing = analyze(app, "Shea Butter")
    known = analyze(app, "Shea Butter", known_concentrations={" Shea Butter ": 2.5})
    assert any("unknown" in note for note in missing["uncertainty_notes"])
    assert any("2.5% w/w" in note for note in known["uncertainty_notes"])
    disagree = analyze(app, "Shea Butter", known_concentrations={
        "Shea Butter": 2.5, "Butyrospermum Parkii Butter": 4,
    })
    assert any("conflicting concentrations" in note for note in disagree["uncertainty_notes"])


def test_otc_skin_protectant_evidence_does_not_apply_to_cosmetic_context(app):
    entry = analyze(app, "Glycerin", category="skincare", product_form="cream")
    active = next(claim for claim in entry["claims"] if claim["id"] == "clm_glycerin_benefit_01")
    assert not active["applies_directly_to_context"]
    assert active["context_status"] == "different_category"
    assert active["source_id"] == "src_fda_skin_protectant_m016_2021"


def test_oral_in_vitro_and_reviewed_conflict_stay_visible(app):
    class ScopedRepository(JsonIngredientRepository):
        def get_reviewed_claims_for_ingredient(self, ingredient_id):
            claims = super().get_reviewed_claims_for_ingredient(ingredient_id)
            if ingredient_id == "ing_glycerin":
                claims[0] = claims[0].model_copy(update={
                    "claim_category": "conflicting_finding", "evidence_strength": "limited",
                    "exposure_context": "In vitro testing of cultured human skin cells",
                })
                claims[1] = claims[1].model_copy(update={"exposure_route": "oral"})
            return claims

    repository = ScopedRepository()
    app.dependency_overrides[get_ingredient_repository] = lambda: repository
    entry = analyze(app, "Glycerin")
    assert len(entry["claims"]) == 3
    assert {claim["context_status"] for claim in entry["claims"]} >= {
        "in_vitro", "different_route",
    }
    assert any("conflicting findings" in note for note in entry["uncertainty_notes"])
    for claim in entry["claims"]:
        if claim["context_status"] in {"in_vitro", "different_route"}:
            assert not claim["applies_directly_to_context"]
