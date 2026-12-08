"""Look up curated regulatory references for a reviewed label."""

from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request

from app.api.dependencies import RepositoryDep
from app.core.config import Settings, get_settings
from app.schemas.regulatory import RegulatoryRequest, RegulatoryResponse
from app.services.analyzer import IngredientAnalyzerService
from app.services.regulatory import load_catalog, regulatory_report

router = APIRouter(prefix="/api", tags=["regulatory"])


def enforce_limit(request: Request) -> None:
    request.app.state.analyze_limiter.check(request)


@router.post(
    "/regulatory", response_model=RegulatoryResponse, dependencies=[Depends(enforce_limit)],
)
def check_label(
    payload: RegulatoryRequest,
    repository: RepositoryDep,
    settings: Annotated[Settings, Depends(get_settings)],
) -> RegulatoryResponse:
    result = IngredientAnalyzerService(repository).analyze(payload.analysis)
    if payload.knowledge_base_version not in (None, result.knowledge_base_version):
        raise HTTPException(409, "The evidence library has changed. Analyze the label again.")
    path = Path(settings.curated_data_dir) if settings.curated_data_dir else None
    return regulatory_report(
        result, load_catalog(path), payload.jurisdiction, datetime.now(UTC).date(),
    )
