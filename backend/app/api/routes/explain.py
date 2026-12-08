"""Stateless explanations of the reviewed evidence for one label."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.dependencies import RepositoryDep
from app.core.config import Settings, get_settings
from app.schemas.common import ErrorResponse
from app.schemas.explanation import ExplainRequest, GroundedSummary
from app.services.analyzer import IngredientAnalyzerService
from app.services.assessor import AIRBORNE_FORMS
from app.services.llm import DisabledLLMProvider, LLMProvider, OllamaLLMProvider, explain

router = APIRouter(prefix="/api", tags=["analysis"])

# Accept only questions we can answer from the claim schema. Unrecognised questions
# (including diagnosis requests) abstain before retrieval or model invocation.
_FUNCTION_QUESTION = "what does it do"
_EVIDENCE_QUESTION = "what evidence applies here"


def get_llm_provider(settings: Annotated[Settings, Depends(get_settings)]) -> LLMProvider:
    if settings.llm_provider == "ollama" and settings.ollama_model:
        try:
            return OllamaLLMProvider(
                base_url=settings.ollama_base_url,
                model=settings.ollama_model,
                timeout_seconds=settings.ollama_timeout_seconds,
            )
        except ValueError:
            return DisabledLLMProvider()
    return DisabledLLMProvider()


def _enforce_limit(request: Request) -> None:
    request.app.state.explain_limiter.check(request)


@router.post(
    "/explain",
    response_model=GroundedSummary,
    dependencies=[Depends(_enforce_limit)],
    responses={409: {"model": ErrorResponse}, 429: {"model": ErrorResponse}},
    summary="Explain selected reviewed findings, with citations and limits",
)
def explain_label(
    payload: ExplainRequest,
    repository: RepositoryDep,
    provider: Annotated[LLMProvider, Depends(get_llm_provider)],
) -> GroundedSummary:
    question = " ".join(payload.question.casefold().split()).removesuffix("?") if (
        payload.question is not None
    ) else None
    if question is not None and question not in (_FUNCTION_QUESTION, _EVIDENCE_QUESTION):
        return GroundedSummary(
            mode="abstained",
            message="Choose a follow-up about ingredient function or applicable evidence. "
                    "A label cannot establish a diagnosis or an individual treatment.",
        )

    # Resolve the original input again. A browser cannot supply evidence or source IDs.
    analysis = IngredientAnalyzerService(repository).analyze(payload.analysis)
    if payload.knowledge_base_version and payload.knowledge_base_version != (
        analysis.knowledge_base_version
    ):
        raise HTTPException(409, "The evidence library has changed. Analyze the label again.")
    context = analysis.product_context
    matched = {}
    allowed = {}
    for entry in analysis.entries:
        ingredient = entry.canonical_ingredient
        if not ingredient or (payload.ingredient_id and ingredient.id != payload.ingredient_id):
            continue
        matched[ingredient.id] = ingredient.canonical_inci
        for claim in entry.claims:
            if (
                claim.applies_directly_to_context and claim.source_id in analysis.sources
                and (question != _FUNCTION_QUESTION or claim.claim_category == "function")
            ):
                allowed[claim.id] = (ingredient.id, claim.source_id)

    routes = ["topical", "not_applicable"]
    if context.product_form in AIRBORNE_FORMS:
        routes.append("inhalation")
    claims = []
    if matched and allowed:
        topic = "cosmetic function" if question == _FUNCTION_QUESTION else "reviewed evidence"
        query = " ".join([topic, context.category, context.product_form, *matched.values()])
        retrieved = repository.retrieve_evidence(
            list(matched), routes, query, limit=len(allowed), eligible_ids=list(allowed),
        )
        for claim in retrieved:
            if allowed.get(claim.id) == (claim.ingredient_id, claim.source_id):
                claims.append(claim)
    return explain(claims, provider, context, question)
