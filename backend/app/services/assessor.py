"""Assess the scope of reviewed evidence against the context selected by the user."""

import re

from app.schemas.analyze import AnalyzedClaim, ClaimContextStatus, ProductContext
from app.schemas.knowledge import Claim, Ingredient, normalize_lookup_key

AIRBORNE_FORMS = {"spray", "powder"}
_ELIGIBLE_CONTEXTS = {"matching_context", "general"}
_SUNSCREEN_ONLY = re.compile(r"^(topical |dermal leave-on )?sunscreens?\b")
_CREAM_OR_LOTION = re.compile(r"\b(?:creams?|lotions?)\b")
_IN_VITRO = re.compile(r"\bin[ -]vitro\b")
_CLEANSING_USE = {
    "topical hair and skin cleansing products", "topical cleansing and shampoo formulations",
}


def _context_status(claim: Claim, context: ProductContext) -> ClaimContextStatus:
    scope = claim.exposure_context.casefold()
    if _IN_VITRO.search(scope):
        return "in_vitro"
    if claim.exposure_route == "inhalation":
        return "matching_context" if context.product_form in AIRBORNE_FORMS else "different_route"
    if claim.exposure_route == "not_applicable":
        return "general"
    if claim.exposure_route != "topical":
        return "different_route"
    if "otc skin protectant" in scope:
        return "different_category"
    if context.product_form in AIRBORNE_FORMS and (
        "non-spray" in scope or "excluding sprays" in scope
        or (_CREAM_OR_LOTION.search(scope) and "sunscreen" in scope)
    ):
        return "different_form"
    leave_on = "leave-on" in scope
    rinse_off = "rinse-off" in scope or scope in _CLEANSING_USE
    if leave_on != rinse_off and leave_on != context.leave_on:
        return "different_application"
    sunscreen_only = bool(_SUNSCREEN_ONLY.search(scope)) and "and pigmented cosmetics" not in scope
    if sunscreen_only and context.category != "sunscreen":
        return "different_category"
    return "matching_context" if leave_on or rinse_off or sunscreen_only else "general"


def assess_claims(claims: list[Claim], context: ProductContext) -> list[AnalyzedClaim]:
    assessed = []
    for claim in claims:
        applicability = _context_status(claim, context)
        fields = claim.model_dump(exclude={"ingredient_id", "review_status",
                                           "reviewed_at", "plain_statement"})
        assessed.append(AnalyzedClaim(
            **fields, context_status=applicability,
            applies_directly_to_context=applicability in _ELIGIBLE_CONTEXTS,
        ))
    return sorted(assessed, key=lambda claim: (
        not claim.applies_directly_to_context,
        claim.exposure_route != "inhalation",
        claim.context_status != "matching_context",
        claim.id,
    ))


def assessment_notes(
    ingredient: Ingredient, claims: list[AnalyzedClaim], context: ProductContext,
    normalized_name: str, detected_nano: bool,
) -> list[str]:
    names = {
        normalize_lookup_key(name) for name in [ingredient.canonical_inci, *ingredient.synonyms]
    }
    names.add(normalized_name)
    supplied = {
        context.known_concentrations[name] for name in names & context.known_concentrations.keys()
    }
    if not supplied:
        notes = [f"Concentration of {ingredient.canonical_inci} is unknown. "
                 "The label order cannot establish a percentage."]
    elif len(supplied) > 1:
        notes = ["The supplied names give conflicting concentrations for this ingredient. "
                 "Concentration is treated as unknown."]
    else:
        notes = [f"User-supplied concentration noted ({next(iter(supplied)):g}% w/w). "
                 "Applicability also depends on formulation and the conditions in each source."]
    if detected_nano:
        notes.append(
            "The label specifies nano form. Check each study for the particle form it used."
        )

    if any(c.exposure_route == "inhalation" for c in claims):
        if context.product_form in AIRBORNE_FORMS:
            notes.append(
                f"Context alert for {context.product_form} use. Airborne particles or droplets "
                "can reach the lungs. Findings from skin application cannot assess lung exposure."
            )
        else:
            notes.append(
                "Inhalation findings concern airborne exposure and do not establish dermal "
                f"risk in a {context.product_form}."
            )
    if any(c.exposure_route in {"oral", "ocular", "systemic"} for c in claims):
        notes.append("Ingestion, eye contact and systemic exposure findings give indirect evidence "
                     "for application to skin. Their effects depend on their studied routes.")
    if any(c.context_status == "in_vitro" for c in claims):
        notes.append("In vitro findings come from lab models. Effects in people using a cosmetic "
                     "on their skin remain uncertain.")
    if any(c.claim_category == "conflicting_finding" for c in claims):
        notes.append("The reviewed evidence includes conflicting findings. Check each finding’s "
                     "source and study conditions before interpreting the difference.")
    if not any(
        c.applies_directly_to_context and c.exposure_route != "not_applicable" for c in claims
    ):
        notes.append("Reviewed exposure evidence for the selected use is limited or unavailable.")
    return notes
