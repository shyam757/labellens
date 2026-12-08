"""Acceptance and edge-case tests for INCI parser, resolver, and `POST /api/analyze`."""

import time

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.services.parser import parse_ingredient_list


def test_ingredient_catalog_is_public_and_returns_only_reviewed_names():
    client = TestClient(create_app(Settings(app_env="test", repository_backend="json")))
    response = client.get("/api/ingredients")
    assert response.status_code == 200
    options = response.json()
    assert len(options) == 53
    assert {"id": "ing_glycerin", "name": "Glycerin"} in options
    assert all(set(option) == {"id", "name"} for option in options)


@pytest.fixture
def client() -> TestClient:
    settings = Settings(
        app_name="labellens-api",
        app_env="test",
        app_version="0.2.0",
        allowed_origins="http://localhost:5173",
        analyze_rate_limit_per_minute=120,
    )
    return TestClient(create_app(settings_override=settings))


def test_parser_preserves_chemical_commas_slashes_and_parentheticals() -> None:
    raw = (
        "Ingredients: Water (Aqua, Eau), 1,2-Hexanediol, 1,2,3-Propanetriol, "
        "Caprylic/Capric Triglyceride; CI 77891 (Titanium Dioxide)\n"
        "Zinc Oxide [nano], Glycerin, glycerin."
    )
    tokens = parse_ingredient_list(raw)
    originals = [t.original_text for t in tokens]
    assert originals == [
        "Water (Aqua, Eau)",
        "1,2-Hexanediol",
        "1,2,3-Propanetriol",
        "Caprylic/Capric Triglyceride",
        "CI 77891 (Titanium Dioxide)",
        "Zinc Oxide [nano]",
        "Glycerin",
        "glycerin",
    ]
    assert tokens[5].detected_nano_qualifier is True
    assert tokens[5].normalized_text == "zinc oxide"
    assert tokens[6].is_duplicate is False
    assert tokens[7].is_duplicate is True
    assert tokens[7].first_occurrence_position == 7


def test_parser_linear_time_on_adversarial_long_input() -> None:
    # Unclosed parens + repeated commas/digits must never trigger ReDoS
    adversarial = "(" * 2000 + "1,2,3,4,5-" * 500 + "Glycerin, Aqua"
    start = time.perf_counter()
    tokens = parse_ingredient_list(adversarial)
    elapsed_ms = (time.perf_counter() - start) * 1000
    assert len(tokens) >= 1
    assert elapsed_ms < 100.0


def test_canonical_and_synonyms_resolve_to_same_record_and_unknown_stays_visible(
    client: TestClient,
) -> None:
    response = client.post(
        "/api/analyze",
        json={
            "ingredients_text": (
                "Aqua, Water, Aqua/Water/Eau, CI 77891 (Titanium Dioxide), "
                "Zinc Oxide (nano), ExampleUnknown"
            ),
            "product_context": {
                "category": "sunscreen",
                "leave_on": True,
                "product_form": "cream",
            },
        },
    )
    assert response.status_code == 200
    body = response.json()

    # Never emit an aggregate safety score or verdict
    serialized_keys = str(body)
    assert "safety_score" not in serialized_keys
    assert "toxicity_score" not in serialized_keys

    entries = body["entries"]
    assert len(entries) == 6

    # Aqua, Water, and Aqua/Water/Eau all resolve to ing_aqua
    assert entries[0]["match_status"] == "exact_match"
    assert entries[0]["canonical_ingredient"]["id"] == "ing_aqua"
    assert entries[1]["match_status"] == "synonym_match"
    assert entries[1]["canonical_ingredient"]["id"] == "ing_aqua"
    assert entries[2]["match_status"] == "synonym_match"
    assert entries[2]["canonical_ingredient"]["id"] == "ing_aqua"

    # CI 77891 (Titanium Dioxide) resolves via dual notation
    assert entries[3]["match_status"] == "synonym_match"
    assert entries[3]["canonical_ingredient"]["id"] == "ing_titanium_dioxide"

    # Zinc Oxide (nano) resolves to ing_zinc_oxide and flags nano qualifier
    assert entries[4]["match_status"] == "exact_match"
    assert entries[4]["detected_nano_qualifier"] is True
    assert entries[4]["canonical_ingredient"]["id"] == "ing_zinc_oxide"

    # Unknown entry stays visible with zero invented claims
    assert entries[5]["original_text"] == "ExampleUnknown"
    assert entries[5]["match_status"] == "unknown"
    assert entries[5]["canonical_ingredient"] is None
    assert entries[5]["claims"] == []
    assert any("Not yet present" in note for note in entries[5]["uncertainty_notes"])


def test_spelling_typos_and_umbrella_aliases_are_never_silently_accepted(
    client: TestClient,
) -> None:
    initial = client.post(
        "/api/analyze",
        json={"ingredients_text": "Glycerinn, Vitamin E"},
    )
    assert initial.status_code == 200
    entries = initial.json()["entries"]

    # Both must be flagged ambiguous, NEVER silently auto-matched
    assert entries[0]["match_status"] == "ambiguous"
    assert entries[0]["canonical_ingredient"] is None
    assert entries[0]["ambiguous_candidates"][0]["ingredient_id"] == "ing_glycerin"

    assert entries[1]["match_status"] == "ambiguous"
    assert entries[1]["canonical_ingredient"] is None
    assert any(
        c["ingredient_id"] == "ing_tocopherol" for c in entries[1]["ambiguous_candidates"]
    )

    # Confirming one candidate and rejecting the other resolves deterministically
    confirmed = client.post(
        "/api/analyze",
        json={
            "ingredients_text": "Glycerinn, Vitamin E",
            "confirmed_resolutions": {
                "glycerinn": "ing_glycerin",
                "vitamin e": "__unknown__",
            },
        },
    )
    assert confirmed.status_code == 200
    conf_entries = confirmed.json()["entries"]
    assert conf_entries[0]["match_status"] == "synonym_match"
    assert conf_entries[0]["user_confirmed"] is True
    assert conf_entries[0]["canonical_ingredient"]["id"] == "ing_glycerin"
    assert len(conf_entries[0]["claims"]) >= 2

    assert conf_entries[1]["match_status"] == "unknown"
    assert conf_entries[1]["user_confirmed"] is True
    assert conf_entries[1]["claims"] == []


def test_reported_label_names_and_incomplete_dictation(client: TestClient) -> None:
    response = client.post(
        "/api/analyze",
        json={
            "ingredients_text": (
                "Shea Butter, Stearic Acid, Cetostearyl Alcohol, Polysorbate 80, "
                "Phenoxyethanol, Parfum"
            )
        },
    )
    assert response.status_code == 200
    assert [entry["canonical_ingredient"]["id"] for entry in response.json()["entries"]] == [
        "ing_shea_butter",
        "ing_stearic_acid",
        "ing_cetearyl_alcohol",
        "ing_polysorbate_80",
        "ing_phenoxyethanol",
        "ing_parfum",
    ]

    uncertain = client.post(
        "/api/analyze", json={"ingredients_text": "She butter, stearic, cetostearyl, polysorbate"}
    )
    assert uncertain.status_code == 200
    assert len(uncertain.json()["entries"]) == 4
    for entry, expected_id in zip(
        uncertain.json()["entries"],
        ("ing_shea_butter", "ing_stearic_acid", "ing_cetearyl_alcohol", "ing_polysorbate_80"),
        strict=True,
    ):
        assert entry["match_status"] == "ambiguous"
        assert entry["canonical_ingredient"] is None
        candidate_ids = {candidate["ingredient_id"] for candidate in entry["ambiguous_candidates"]}
        assert expected_id in candidate_ids


def test_short_botanical_names_offer_candidates_and_keep_the_original(client: TestClient) -> None:
    short_names = "she butter, grape extract, apple extract, pineapple extract, strawberry extract"
    expected_ids = (
        "ing_shea_butter",
        "ing_grape_fruit_extract",
        "ing_apple_fruit_extract",
        "ing_pineapple_fruit_extract",
        "ing_strawberry_fruit_extract",
    )
    response = client.post("/api/analyze", json={"ingredients_text": short_names})
    assert response.status_code == 200
    entries = response.json()["entries"]
    assert [entry["original_text"] for entry in entries] == short_names.split(", ")
    for entry, expected_id in zip(entries, expected_ids, strict=True):
        assert entry["match_status"] == "ambiguous"
        assert entry["canonical_ingredient"] is None
        assert expected_id in {option["ingredient_id"] for option in entry["ambiguous_candidates"]}
    assert "ing_grape_seed_extract" in {
        option["ingredient_id"] for option in entries[1]["ambiguous_candidates"]
    }

    confirmed = client.post(
        "/api/analyze",
        json={
            "ingredients_text": short_names,
            "confirmed_resolutions": dict(zip(short_names.split(", "), expected_ids, strict=True)),
        },
    )
    assert confirmed.status_code == 200
    assert [entry["canonical_ingredient"]["id"] for entry in confirmed.json()["entries"]] == list(
        expected_ids
    )


def test_verified_fruit_names_and_explicit_polysorbate_grades_match(client: TestClient) -> None:
    response = client.post(
        "/api/analyze",
        json={
            "ingredients_text": (
                "Grape Seed Extract, Apple Fruit Extract, Pineapple Fruit Extract, "
                "Fragaria Ananassa Fruit Extract, Polysorbate Twenty, Polysorbate Sixty, "
                "Polysorbate Eighty"
            )
        },
    )
    assert response.status_code == 200
    assert [entry["canonical_ingredient"]["id"] for entry in response.json()["entries"]] == [
        "ing_grape_seed_extract",
        "ing_apple_fruit_extract",
        "ing_pineapple_fruit_extract",
        "ing_strawberry_fruit_extract",
        "ing_polysorbate_20",
        "ing_polysorbate_60",
        "ing_polysorbate_80",
    ]


def test_strawberry_fruit_does_not_specify_the_species(client: TestClient) -> None:
    response = client.post(
        "/api/analyze", json={"ingredients_text": "Strawberry Fruit Extract"}
    )
    assert response.status_code == 200
    entry = response.json()["entries"][0]
    assert entry["match_status"] == "ambiguous"
    assert entry["canonical_ingredient"] is None
    assert {option["canonical_inci"] for option in entry["ambiguous_candidates"]} == {
        "Fragaria Ananassa (Strawberry) Fruit Extract",
        "Fragaria Vesca (Strawberry) Fruit Extract",
    }


def test_bare_polysorbate_has_grade_options_instead_of_a_default(client: TestClient) -> None:
    response = client.post(
        "/api/analyze",
        json={"ingredients_text": "Polysorbate", "product_context": {"category": "sunscreen"}},
    )
    assert response.status_code == 200
    entry = response.json()["entries"][0]
    assert entry["match_status"] == "ambiguous"
    assert entry["canonical_ingredient"] is None
    assert {option["ingredient_id"] for option in entry["ambiguous_candidates"]} == {
        "ing_polysorbate_20",
        "ing_polysorbate_60",
        "ing_polysorbate_80",
    }


def test_phase_2b_recognizes_label_names_with_reviewed_sources(client: TestClient) -> None:
    response = client.post(
        "/api/analyze",
        json={
            "ingredients_text": (
                "Glycolic Acid, Lactic Acid, Citric Acid, Salicylic Acid, Panthenol, Allantoin, "
                "Avobenzone, Octisalate, 1,2-Hexanediol, Caprylic/Capric Triglyceride, "
                "PEG-100 Stearate, Xanthan Gum"
            )
        },
    )
    assert response.status_code == 200
    result = response.json()
    assert result["coverage_summary"]["recognized_entries"] == 12
    for entry in result["entries"]:
        assert entry["match_status"] == (
            "synonym_match" if entry["original_text"] in {"Avobenzone", "Octisalate"}
            else "exact_match"
        )
        assert len(entry["claims"]) >= 2
        assert {claim["source_id"] for claim in entry["claims"]} <= result["sources"].keys()


def test_route_separation_between_cream_and_spray_contexts(client: TestClient) -> None:
    cream_resp = client.post(
        "/api/analyze",
        json={
            "ingredients_text": "Titanium Dioxide",
            "product_context": {
                "category": "sunscreen",
                "leave_on": True,
                "product_form": "cream",
            },
        },
    )
    spray_resp = client.post(
        "/api/analyze",
        json={
            "ingredients_text": "Titanium Dioxide",
            "product_context": {
                "category": "sunscreen",
                "leave_on": True,
                "product_form": "spray",
            },
        },
    )
    assert cream_resp.status_code == 200
    assert spray_resp.status_code == 200

    cream_entry = cream_resp.json()["entries"][0]
    spray_entry = spray_resp.json()["entries"][0]

    cream_inh = next(c for c in cream_entry["claims"] if c["exposure_route"] == "inhalation")
    spray_inh = next(c for c in spray_entry["claims"] if c["exposure_route"] == "inhalation")

    assert cream_inh["applies_directly_to_context"] is False
    assert spray_inh["applies_directly_to_context"] is True
    assert any("do not establish dermal risk" in n for n in cream_entry["uncertainty_notes"])
    assert any("Context alert" in n for n in spray_entry["uncertainty_notes"])

    # Every returned claim's source_id must exist in top-level `sources`
    sources = cream_resp.json()["sources"]
    for clm in cream_entry["claims"]:
        assert clm["source_id"] in sources


def test_empty_oversized_and_excess_entry_inputs_are_rejected_cleanly(
    client: TestClient,
) -> None:
    # Whitespace-only input
    blank = client.post("/api/analyze", json={"ingredients_text": "   \n\t  "})
    assert blank.status_code == 422
    assert blank.json()["error"]["code"] == "VALIDATION_ERROR"

    # Punctuation-only input (0 valid tokens after parsing)
    punct = client.post("/api/analyze", json={"ingredients_text": " , ; ... "})
    assert punct.status_code == 422
    assert punct.json()["error"]["code"] == "VALIDATION_ERROR"

    # Oversized text > 10,000 chars
    huge_text = "Glycerin, " * 1100
    oversized = client.post("/api/analyze", json={"ingredients_text": huge_text})
    assert oversized.status_code == 422
    assert oversized.json()["error"]["code"] == "VALIDATION_ERROR"

    # > 200 parsed entries within 10,000 chars
    too_many = ", ".join(f"Ing{i}" for i in range(205))
    excess = client.post("/api/analyze", json={"ingredients_text": too_many})
    assert excess.status_code == 422
    assert "maximum of 200" in excess.json()["error"]["message"]

    # Unexpected extra field rejected
    extra_field = client.post(
        "/api/analyze",
        json={"ingredients_text": "Aqua", "safety_score": 100},
    )
    assert extra_field.status_code == 422


def test_rate_limiter_enforces_429_when_limit_exceeded() -> None:
    strict_settings = Settings(
        app_env="test",
        analyze_rate_limit_per_minute=2,
    )
    limited_client = TestClient(create_app(settings_override=strict_settings))

    assert limited_client.post("/api/analyze", json={"ingredients_text": "Aqua"}).status_code == 200
    assert limited_client.post("/api/analyze", json={"ingredients_text": "Aqua"}).status_code == 200
    third = limited_client.post("/api/analyze", json={"ingredients_text": "Aqua"})
    assert third.status_code == 429
    assert third.json()["error"]["code"] == "RATE_LIMITED"
