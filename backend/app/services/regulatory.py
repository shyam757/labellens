"""Select fresh rules for the resolved ingredient and reviewed product scope."""

from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path

from app.repositories.json_repo import default_curated_data_dir
from app.schemas.analyze import AnalyzedEntry, AnalyzeResponse, ProductContext
from app.schemas.regulatory import (
    Jurisdiction,
    MatchBasis,
    RegulatoryCatalog,
    RegulatoryEntry,
    RegulatoryRecord,
    RegulatoryResponse,
    RegulatorySource,
    UnverifiedReason,
    printed_name_key,
)

REVIEW_WINDOW = timedelta(days=180)


@lru_cache(maxsize=8)
def load_catalog(path: Path | None = None) -> RegulatoryCatalog:
    catalog_file = (path or default_curated_data_dir()) / "regulatory.json"
    try:
        contents = catalog_file.read_text(encoding="utf-8")
    except FileNotFoundError:
        return RegulatoryCatalog(version="0.0.0")
    return RegulatoryCatalog.model_validate_json(contents)


def is_current_review(source: RegulatorySource, as_of: date) -> bool:
    return timedelta(0) <= as_of - source.last_checked_date <= REVIEW_WINDOW


def rule_status(
    rule: RegulatoryRecord, context: ProductContext, as_of: date,
) -> UnverifiedReason | None:
    if rule.expires_on is not None and as_of >= rule.expires_on:
        return "not_effective"
    if not is_current_review(rule, as_of):
        return "stale"
    if (
        context.category not in rule.categories
        or (rule.forms is not None and context.product_form not in rule.forms)
        or (rule.leave_on is not None and context.leave_on != rule.leave_on)
    ):
        return "outside_scope"
    return None


def lookup_entry(
    entry: AnalyzedEntry, context: ProductContext, rules: list[RegulatoryRecord], as_of: date,
) -> RegulatoryEntry:
    ingredient = entry.canonical_ingredient
    match_basis: MatchBasis | None = None
    candidates = []
    if ingredient is not None:
        candidates = [rule for rule in rules if rule.ingredient_id == ingredient.id]
        match_basis = "resolved_ingredient"
    elif entry.match_status == "unknown" and not entry.user_confirmed:
        printed_name = printed_name_key(entry.original_text)
        candidates = [
            rule for rule in rules
            if rule.exact_name is not None and printed_name_key(rule.exact_name) == printed_name
        ]
        match_basis = "exact_regulatory_name"

    latest_effective: dict[str, RegulatoryRecord] = {}
    for rule in sorted(candidates, key=lambda version: version.effective_date):
        if rule.effective_date <= as_of:
            latest_effective[rule.rule_id] = rule
    verified = []
    reasons = set()
    for rule in latest_effective.values():
        reason = rule_status(rule, context, as_of)
        if reason is None:
            verified.append(rule)
        else:
            reasons.add(reason)

    reason: UnverifiedReason | None = None
    if not verified:
        if "stale" in reasons:
            reason = "stale"
        elif "outside_scope" in reasons:
            reason = "outside_scope"
        elif candidates:
            reason = "not_effective"
        else:
            reason = "no_record" if ingredient else "unresolved"
    return RegulatoryEntry(
        position=entry.position,
        original_text=entry.original_text,
        ingredient_name=ingredient.canonical_inci if ingredient else entry.original_text,
        state="verified_reference" if verified else "unverified",
        match_basis=match_basis if candidates else None,
        reason=reason,
        rules=verified,
    )


def regulatory_report(
    analysis: AnalyzeResponse, catalog: RegulatoryCatalog, jurisdiction: Jurisdiction, as_of: date,
) -> RegulatoryResponse:
    framework = catalog.frameworks.get(jurisdiction)
    if framework and (framework.effective_date > as_of or not is_current_review(framework, as_of)):
        framework = None
    rules = [rule for rule in catalog.rules if rule.jurisdiction == jurisdiction]
    return RegulatoryResponse(
        jurisdiction=jurisdiction,
        catalog_version=catalog.version,
        as_of=as_of,
        framework=framework,
        entries=[
            lookup_entry(entry, analysis.product_context, rules, as_of)
            for entry in analysis.entries
        ],
    )
