"""Scientific-integrity and schema-validation tests for the curated knowledge base."""

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.repositories.json_repo import JsonIngredientRepository, default_curated_data_dir
from app.schemas.knowledge import (
    Claim,
    EvidenceSource,
    Ingredient,
    KnowledgeBaseBundle,
)

EXPECTED_STARTER_INGREDIENTS = {
    "Aqua",
    "Glycerin",
    "Niacinamide",
    "Polysorbate 80",
    "Phenoxyethanol",
    "Tocopherol",
    "Zinc Oxide",
    "Titanium Dioxide",
    "Sodium Hyaluronate",
    "Dimethicone",
}


@pytest.fixture(scope="module")
def curated_repo() -> JsonIngredientRepository:
    return JsonIngredientRepository(data_dir=default_curated_data_dir())


def test_curated_dataset_loads_and_covers_all_10_starter_ingredients(
    curated_repo: JsonIngredientRepository,
) -> None:
    assert curated_repo.get_kb_version() == "0.5.3"
    reviewed = curated_repo.list_reviewed_ingredients()
    assert len(reviewed) == 53
    assert EXPECTED_STARTER_INGREDIENTS <= {ing.canonical_inci for ing in reviewed}


def test_every_curated_source_has_verified_url_or_doi_and_access_date(
    curated_repo: JsonIngredientRepository,
) -> None:
    bundle = curated_repo.bundle
    assert len(bundle.sources) >= 10
    for src in bundle.sources:
        assert src.url_or_doi.startswith("https://") or src.url_or_doi.startswith("10.")
        assert src.accessed_date is not None
        assert len(src.license_or_usage_rights) >= 5


def test_every_reviewed_ingredient_has_complete_claim_provenance(
    curated_repo: JsonIngredientRepository,
) -> None:
    for ing in curated_repo.list_reviewed_ingredients():
        claims = curated_repo.get_reviewed_claims_for_ingredient(ing.id)
        assert len(claims) >= 2, f"{ing.canonical_inci} should have at least 2 reviewed claims"

        source_map = curated_repo.get_sources_by_ids(clm.source_id for clm in claims)
        for clm in claims:
            assert clm.source_id in source_map
            assert len(clm.supporting_passage) >= 15
            assert len(clm.limitations) >= 10
            assert len(clm.evidence_rationale) >= 10


def test_mineral_uv_filters_explicitly_separate_topical_and_inhalation_routes(
    curated_repo: JsonIngredientRepository,
) -> None:
    for mineral_id in ("ing_zinc_oxide", "ing_titanium_dioxide"):
        claims = curated_repo.get_reviewed_claims_for_ingredient(mineral_id)
        routes_by_category = {(clm.claim_category, clm.exposure_route) for clm in claims}
        assert ("exposure_risk_context", "topical") in routes_by_category
        assert ("hazard", "inhalation") in routes_by_category


def test_draft_ingredients_and_draft_claims_are_never_returned_as_verified(
    tmp_path: Path,
) -> None:
    (tmp_path / "manifest.json").write_text(
        json.dumps(
            {
                "kb_version": "0.2.0-test",
                "updated_at": "2026-12-05",
                "description": "Synthetic mixed reviewed and draft bundle for filtering test.",
            }
        ),
        encoding="utf-8",
    )
    (tmp_path / "sources.json").write_text(
        json.dumps(
            [
                {
                    "id": "src_test_01",
                    "title": "PubChem Compound Summary Test Source",
                    "authors_or_org": "NCBI PubChem",
                    "source_type": "chemical_database",
                    "url_or_doi": "https://pubchem.ncbi.nlm.nih.gov/compound/753",
                    "published_date": "2026",
                    "accessed_date": "2026-12-05",
                    "license_or_usage_rights": "Public domain test record",
                }
            ]
        ),
        encoding="utf-8",
    )
    (tmp_path / "ingredients.json").write_text(
        json.dumps(
            [
                {
                    "id": "ing_reviewed_one",
                    "canonical_inci": "Glycerin",
                    "synonyms": ["Glycerol"],
                    "functions": ["humectant"],
                    "plain_summary": (
                        "Reviewed humectant ingredient used for testing repository filtering."
                    ),
                    "record_status": "reviewed",
                    "version": "1.0.0",
                    "last_reviewed_at": "2026-12-05",
                },
                {
                    "id": "ing_draft_two",
                    "canonical_inci": "Experimental Extract",
                    "synonyms": [],
                    "functions": ["skin_conditioning"],
                    "plain_summary": (
                        "Unreviewed draft ingredient that must never leak to public lookups."
                    ),
                    "record_status": "draft",
                    "version": "0.1.0",
                    "last_reviewed_at": None,
                },
            ]
        ),
        encoding="utf-8",
    )
    (tmp_path / "claims.json").write_text(
        json.dumps(
            [
                {
                    "id": "clm_reviewed_01",
                    "ingredient_id": "ing_reviewed_one",
                    "source_id": "src_test_01",
                    "claim_category": "exposure_risk_context",
                    "statement": "Reviewed topical hydration and tolerability statement for test.",
                    "supporting_passage": "Supporting passage from verified test source.",
                    "exposure_route": "topical",
                    "exposure_context": "Leave-on skincare",
                    "evidence_strength": "strong",
                    "evidence_rationale": "Consistent clinical dermal safety assessment.",
                    "limitations": "Concentration in finished formula is unknown.",
                    "review_status": "reviewed",
                    "reviewed_at": "2026-12-05",
                },
                {
                    "id": "clm_draft_on_reviewed_02",
                    "ingredient_id": "ing_reviewed_one",
                    "source_id": "src_test_01",
                    "claim_category": "benefit",
                    "statement": "Unreviewed draft claim attached to a reviewed ingredient.",
                    "supporting_passage": "Draft passage awaiting curator verification.",
                    "exposure_route": "topical",
                    "exposure_context": "Topical creams",
                    "evidence_strength": "not_applicable",
                    "evidence_rationale": "Unreviewed draft placeholder rationale.",
                    "limitations": "Not yet reviewed by human curator.",
                    "review_status": "draft",
                    "reviewed_at": None,
                },
            ]
        ),
        encoding="utf-8",
    )

    repo = JsonIngredientRepository(data_dir=tmp_path)
    assert repo.count_reviewed_ingredients() == 1
    assert repo.get_reviewed_ingredient("ing_draft_two") is None
    assert repo.get_reviewed_claims_for_ingredient("ing_draft_two") == []

    claims = repo.get_reviewed_claims_for_ingredient("ing_reviewed_one")
    assert [c.id for c in claims] == ["clm_reviewed_01"]


def test_schema_rejects_dangling_source_id_and_silent_synonym_collision() -> None:
    base_manifest = {
        "kb_version": "0.2.0",
        "updated_at": "2026-12-05",
        "description": "Integrity validation test bundle.",
    }
    valid_source = {
        "id": "src_valid",
        "title": "Valid Primary Assessment",
        "authors_or_org": "CIR Expert Panel",
        "source_type": "safety_assessment",
        "url_or_doi": "https://doi.org/10.1177/1091581819883820",
        "published_date": "2019",
        "accessed_date": "2026-12-05",
        "license_or_usage_rights": "Citation with original summary",
    }
    ing_a = {
        "id": "ing_a",
        "canonical_inci": "Tocopherol",
        "synonyms": ["Shared Alias"],
        "functions": ["antioxidant"],
        "plain_summary": "First antioxidant ingredient for collision testing.",
        "record_status": "reviewed",
        "version": "1.0.0",
        "last_reviewed_at": "2026-12-05",
    }
    ing_b_colliding = {
        "id": "ing_b",
        "canonical_inci": "Tocopheryl Acetate",
        "synonyms": ["shared alias"],
        "functions": ["antioxidant"],
        "plain_summary": "Second antioxidant ingredient colliding on Shared Alias.",
        "record_status": "reviewed",
        "version": "1.0.0",
        "last_reviewed_at": "2026-12-05",
    }
    valid_claim_a = {
        "id": "clm_a",
        "ingredient_id": "ing_a",
        "source_id": "src_valid",
        "claim_category": "exposure_risk_context",
        "statement": "Reviewed statement for ingredient A.",
        "supporting_passage": "Verified supporting passage for ingredient A.",
        "exposure_route": "topical",
        "exposure_context": "Topical emulsions",
        "evidence_strength": "strong",
        "evidence_rationale": "Reviewed panel assessment.",
        "limitations": "Concentration unknown.",
        "review_status": "reviewed",
        "reviewed_at": "2026-12-05",
    }

    # 1. Colliding synonyms across distinct ingredients must fail validation
    with pytest.raises(ValidationError, match="Silent alias collision"):
        KnowledgeBaseBundle.model_validate(
            {
                "manifest": base_manifest,
                "sources": [valid_source],
                "ingredients": [ing_a, ing_b_colliding],
                "claims": [
                    valid_claim_a,
                    {**valid_claim_a, "id": "clm_b", "ingredient_id": "ing_b"},
                ],
            }
        )

    # 2. Claim referencing a missing source_id must fail validation
    with pytest.raises(ValidationError, match="unknown source_id"):
        KnowledgeBaseBundle.model_validate(
            {
                "manifest": base_manifest,
                "sources": [valid_source],
                "ingredients": [ing_a],
                "claims": [{**valid_claim_a, "source_id": "src_missing"}],
            }
        )


def test_schema_forbids_safety_score_and_ungraded_reviewed_hazard_claims() -> None:
    # Aggregate safety_score field is strictly rejected by extra="forbid"
    with pytest.raises(ValidationError):
        Ingredient.model_validate(
            {
                "id": "ing_bad_score",
                "canonical_inci": "Glycerin",
                "synonyms": [],
                "functions": ["humectant"],
                "plain_summary": "Attempt to smuggle a prohibited safety_score field.",
                "record_status": "reviewed",
                "version": "1.0.0",
                "last_reviewed_at": "2026-12-05",
                "safety_score": 95,
            }
        )

    # Reviewed hazard claim cannot evade assigning an explicit evidence_strength grade
    with pytest.raises(ValidationError, match="evidence_strength"):
        Claim.model_validate(
            {
                "id": "clm_ungraded",
                "ingredient_id": "ing_glycerin",
                "source_id": "src_cir_glycerin_2019",
                "claim_category": "hazard",
                "statement": "Reviewed hazard claim missing a real evidence grade.",
                "supporting_passage": "Supporting passage text for validation check.",
                "exposure_route": "topical",
                "exposure_context": "Topical cosmetics",
                "evidence_strength": "not_applicable",
                "evidence_rationale": "Attempted to skip grading.",
                "limitations": "Test limitation note.",
                "review_status": "reviewed",
                "reviewed_at": "2026-12-05",
            }
        )

    # Source without https:// or DOI is rejected
    with pytest.raises(ValidationError, match="url_or_doi"):
        EvidenceSource.model_validate(
            {
                "id": "src_bad_url",
                "title": "Unverified Blog Post",
                "authors_or_org": "Unknown",
                "source_type": "primary_study",
                "url_or_doi": "http://unsecured-blog.invalid/post",
                "published_date": "2024",
                "accessed_date": "2026-12-05",
                "license_or_usage_rights": "Unknown rights",
            }
        )
