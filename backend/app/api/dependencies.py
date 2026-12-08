"""Give each database-backed request a consistent read of the published evidence."""

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, HTTPException

from app.repositories.base import IngredientRepository
from app.repositories.json_repo import get_ingredient_repository
from app.repositories.postgres_repo import PostgresIngredientRepository


def request_repository(
    repository: Annotated[IngredientRepository, Depends(get_ingredient_repository)],
) -> Iterator[IngredientRepository]:
    if isinstance(repository, PostgresIngredientRepository):
        import psycopg

        try:
            with repository.snapshot() as reader:
                yield reader
        except psycopg.Error as exc:
            raise HTTPException(503, "The evidence library is temporarily unavailable.") from exc
    else:
        yield repository


RepositoryDep = Annotated[IngredientRepository, Depends(request_repository)]
