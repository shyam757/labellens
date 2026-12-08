"""Market-specific references with independently versioned rules and review dates."""

from datetime import date
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, model_validator

from app.schemas.analyze import AnalyzeRequest, ProductCategory, ProductForm, StrictApiSchema

Jurisdiction = Literal["EU", "US", "IN"]
MatchBasis = Literal["resolved_ingredient", "exact_regulatory_name"]
UnverifiedReason = Literal["no_record", "unresolved", "outside_scope", "stale", "not_effective"]
OFFICIAL_HOSTS = {
    "EU": {"eur-lex.europa.eu"},
    "US": {"www.accessdata.fda.gov", "www.fda.gov"},
    "IN": {"cdsco.gov.in", "www.cdsco.gov.in", "standards.bis.gov.in"},
}


def printed_name_key(value: str) -> str:
    return " ".join(value.casefold().split())


class RegulatorySource(StrictApiSchema):
    jurisdiction: Jurisdiction
    title: str = Field(min_length=1)
    source_url: str
    reference: str = Field(min_length=1)
    effective_date: date
    last_checked_date: date
    conditions: str = Field(min_length=1)

    @model_validator(mode="after")
    def validate_source_url(self):
        url = urlsplit(self.source_url)
        if url.scheme != "https" or url.netloc not in OFFICIAL_HOSTS[self.jurisdiction]:
            raise ValueError("Cite an official HTTPS source for the selected market.")
        return self


class RegulatoryRecord(RegulatorySource):
    rule_id: str = Field(pattern=r"^[a-z0-9_-]+$")
    ingredient_id: str | None = Field(default=None, pattern=r"^ing_[a-z0-9_]+$")
    exact_name: str | None = Field(default=None, min_length=1)
    categories: list[ProductCategory] = Field(min_length=1)
    forms: list[ProductForm] | None = Field(default=None, min_length=1)
    leave_on: bool | None = None
    expires_on: date | None = None
    max_concentration_pct: float | None = Field(default=None, gt=0, le=100)
    concentration_basis: str | None = Field(default=None, min_length=1)

    @model_validator(mode="after")
    def validate_record(self):
        if (self.ingredient_id is None) == (self.exact_name is None):
            raise ValueError("Use either one canonical ingredient ID or one exact printed name.")
        if self.exact_name and not printed_name_key(self.exact_name):
            raise ValueError("An exact printed name cannot be blank.")
        if self.expires_on is not None and self.expires_on <= self.effective_date:
            raise ValueError("A rule must take effect before it expires.")
        if (self.max_concentration_pct is None) != (self.concentration_basis is None):
            raise ValueError("A published percentage requires its concentration basis.")
        return self


class RegulatoryCatalog(StrictApiSchema):
    version: str = Field(pattern=r"^\d+\.\d+\.\d+$")
    frameworks: dict[Jurisdiction, RegulatorySource] = Field(default_factory=dict)
    rules: list[RegulatoryRecord] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_catalog(self):
        if any(market != source.jurisdiction for market, source in self.frameworks.items()):
            raise ValueError("Framework jurisdiction must match its market key.")
        revisions = set()
        identities = {}
        for rule in self.rules:
            key = (rule.jurisdiction, rule.rule_id)
            revision = (*key, rule.effective_date)
            identity = (rule.ingredient_id, rule.exact_name)
            if revision in revisions or identities.get(key, identity) != identity:
                raise ValueError("Each rule needs a stable identity and unique revision dates.")
            revisions.add(revision)
            identities[key] = identity
        return self


class RegulatoryRequest(StrictApiSchema):
    jurisdiction: Jurisdiction
    analysis: AnalyzeRequest
    knowledge_base_version: str | None = Field(default=None, min_length=1, max_length=80)


class RegulatoryEntry(StrictApiSchema):
    position: int
    ingredient_name: str
    original_text: str
    state: Literal["verified_reference", "unverified"]
    match_basis: MatchBasis | None = None
    reason: UnverifiedReason | None = None
    rules: list[RegulatoryRecord] = Field(default_factory=list)


class RegulatoryResponse(StrictApiSchema):
    jurisdiction: Jurisdiction
    catalog_version: str
    as_of: date
    framework: RegulatorySource | None
    entries: list[RegulatoryEntry]
