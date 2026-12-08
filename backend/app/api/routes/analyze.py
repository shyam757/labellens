"""Deterministic ingredient analysis route (`POST /api/analyze`)."""

from fastapi import APIRouter, Depends, Request

from app.api.dependencies import RepositoryDep
from app.core.rate_limit import SlidingWindowRateLimiter
from app.schemas.analyze import AnalyzeRequest, AnalyzeResponse, StrictApiSchema
from app.schemas.common import ErrorResponse
from app.services.analyzer import IngredientAnalyzerService

router = APIRouter(prefix="/api", tags=["analysis"])


class IngredientOption(StrictApiSchema):
    id: str
    name: str

def _enforce_analyze_rate_limit(request: Request) -> None:
    limiter: SlidingWindowRateLimiter | None = getattr(
        request.app.state, "analyze_limiter", None
    )
    if limiter is not None:
        limiter.check(request)


@router.get("/ingredients", dependencies=[Depends(_enforce_analyze_rate_limit)])
def list_ingredients(repository: RepositoryDep) -> list[IngredientOption]:
    """List the reviewed names that users can select as avoidance preferences."""
    return [
        IngredientOption(id=ingredient.id, name=ingredient.canonical_inci)
        for ingredient in repository.list_reviewed_ingredients()
    ]


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    responses={
        422: {"model": ErrorResponse, "description": "Input validation failed"},
        429: {"model": ErrorResponse, "description": "Rate limit exceeded"},
    },
    dependencies=[Depends(_enforce_analyze_rate_limit)],
    summary="Parse, match, and retrieve claim-linked evidence for an ingredient list",
)
def analyze_ingredients(
    payload: AnalyzeRequest,
    repository: RepositoryDep,
) -> AnalyzeResponse:
    """Run deterministic INCI parsing, resolution, and provenance-linked retrieval."""
    analyzer = IngredientAnalyzerService(repository)
    return analyzer.analyze(payload)
