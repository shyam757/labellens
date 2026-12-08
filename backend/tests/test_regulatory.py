"""Regulatory records remain local to their market, reviewed use and dates."""

from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient

from app.api.routes import regulatory
from app.core.config import Settings
from app.main import create_app
from app.schemas.regulatory import RegulatoryCatalog
from app.services.regulatory import load_catalog


@pytest.fixture
def client(monkeypatch):
    class ReviewDate(datetime):
        @classmethod
        def now(cls, tz=None):
            return cls(2026, 12, 6, tzinfo=tz)

    monkeypatch.setattr(regulatory, "datetime", ReviewDate)
    return TestClient(create_app(Settings(app_env="test")))


def check(client, market, text, *, category="sunscreen", form="cream", leave_on=True):
    return client.post("/api/regulatory", json={
        "jurisdiction": market,
        "analysis": {"ingredients_text": text, "product_context": {
            "category": category, "product_form": form, "leave_on": leave_on,
        }},
    })


def test_jurisdiction_filtering_and_missing_records(client):
    label = "Zinc Oxide, Phenoxyethanol, Polysorbate, Something Unlisted"
    eu = check(client, "EU", label).json()
    us = check(client, "US", label).json()
    assert eu["entries"][1]["rules"][0]["max_concentration_pct"] == 1
    assert us["entries"][1]["state"] == "unverified"
    for report, market in [(eu, "EU"), (us, "US")]:
        assert report["entries"][0]["rules"][0]["jurisdiction"] == market
        for row in report["entries"][2:]:
            assert row["state"] == "unverified" and row["rules"] == []


def test_context_boundaries_keep_uv_limits_out_of_rinse_off_and_inhalable_forms(client):
    for form, leave_on in [("spray", True), ("powder", True), ("cream", False)]:
        report = check(client, "EU", "Zinc Oxide (nano)", form=form, leave_on=leave_on).json()
        row = report["entries"][0]
        assert row["state"] == "unverified"
        assert row["reason"] == "outside_scope"
        assert row["rules"] == []


def test_india_has_a_verified_rule_for_an_exact_printed_name(client):
    label = "Hexachlorophene, Zinc Oxide, Hexachlorophen"
    report = check(client, "IN", label, category="skincare").json()
    assert "CDSCO" in report["framework"]["title"]
    assert report["entries"][0]["rules"][0]["reference"] == "Rule 39(4)"
    assert report["entries"][0]["match_basis"] == "exact_regulatory_name"
    assert report["entries"][1]["state"] == "unverified"
    assert report["entries"][2]["state"] == "unverified"


def test_jurisdiction_and_analysis_snapshot_are_validated(client):
    assert check(client, "XX", "Zinc Oxide").status_code == 422
    response = client.post("/api/regulatory", json={
        "jurisdiction": "EU",
        "analysis": {"ingredients_text": "Zinc Oxide"},
        "knowledge_base_version": "older-release",
    })
    assert response.status_code == 409


@pytest.mark.parametrize(("effective", "reviewed", "expires", "reason"), [
    (date(2026, 12, 7), date(2026, 12, 6), None, None),
    (date(2026, 1, 1), date(2026, 1, 1), None, "stale"),
    (date(2026, 11, 1), date(2026, 12, 7), None, "stale"),
    (date(2026, 11, 1), date(2026, 12, 6), date(2026, 12, 6), "not_effective"),
])
def test_latest_effective_revision_controls_visibility(
    client, monkeypatch, effective, reviewed, expires, reason,
):
    rule = next(rule for rule in load_catalog().rules if rule.rule_id == "zinc-oxide-uv-filter")
    revision = rule.model_copy(update={
        "effective_date": effective, "last_checked_date": reviewed, "expires_on": expires,
    })
    catalog = RegulatoryCatalog(version="1.1.0", rules=[rule, revision])
    monkeypatch.setattr(regulatory, "load_catalog", lambda _path: catalog)
    row = check(client, "EU", "Zinc Oxide").json()["entries"][0]
    assert row["reason"] == reason
    if reason is None:
        assert row["rules"][0]["effective_date"] == rule.effective_date.isoformat()
    else:
        assert row["rules"] == []
