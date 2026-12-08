"""Service health check route."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.dependencies import RepositoryDep
from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse

router = APIRouter(tags=["system"])

SettingsDep = Annotated[Settings, Depends(get_settings)]


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Check API health and loaded knowledge base metadata",
)
def get_health(settings: SettingsDep, repository: RepositoryDep) -> HealthResponse:
    """Return liveness status, loaded knowledge base version, and reviewed record count."""
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        knowledge_base_version=repository.get_kb_version(),
        reviewed_ingredient_count=repository.count_reviewed_ingredients(),
    )
