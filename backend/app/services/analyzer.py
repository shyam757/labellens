"""End-to-end deterministic ingredient analysis orchestrator."""

from uuid import uuid4

from fastapi import HTTPException, status

from app.repositories.base import IngredientRepository
from app.schemas.analyze import (
    MAX_PARSED_ENTRIES,
    AnalyzedClaim,
    AnalyzedEntry,
    AnalyzeRequest,
    AnalyzeResponse,
    CoverageSummary,
    ResolvedIngredientSummary,
)
from app.services.assessor import assess_claims, assessment_notes
from app.services.parser import parse_ingredient_list
from app.services.resolver import IngredientResolver

_GLOBAL_LIMITATIONS_BASE: tuple[str, ...] = (
    "Ingredient lists alone do not disclose exact concentrations (unless stated), formulation pH, "
    "particle coating, raw-material purity, or finished-product stability.",
    "LabelLens intentionally does not generate a composite product safety score: chemical hazard "
    "depends on exposure route, dose, and formulation context.",
    "Educational information only — not a medical diagnosis, allergy guarantee, or "
    "SPF/safety certification.",
)


class IngredientAnalyzerService:
    """Orchestrates parsing, deterministic resolution, claim assembly, and coverage counts."""

    def __init__(self, repository: IngredientRepository) -> None:
        self._repo = repository
        self._resolver = IngredientResolver(repository)

    def analyze(self, request: AnalyzeRequest) -> AnalyzeResponse:
        parsed_tokens = parse_ingredient_list(request.ingredients_text)
        if not parsed_tokens:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="No valid ingredient names could be parsed from the supplied text.",
            )
        if len(parsed_tokens) > MAX_PARSED_ENTRIES:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=(
                    f"Ingredient list contains {len(parsed_tokens)} entries, exceeding the "
                    f"maximum of {MAX_PARSED_ENTRIES} entries per analysis."
                ),
            )

        referenced_source_ids: set[str] = set()
        analyzed_entries: list[AnalyzedEntry] = []

        exact_count = 0
        synonym_count = 0
        ambiguous_count = 0
        unknown_count = 0
        duplicate_count = 0

        for token in parsed_tokens:
            if token.is_duplicate:
                duplicate_count += 1

            resolution = self._resolver.resolve(
                token=token,
                confirmed_resolutions=request.confirmed_resolutions,
            )

            if resolution.match_status == "exact_match":
                exact_count += 1
            elif resolution.match_status == "synonym_match":
                synonym_count += 1
            elif resolution.match_status == "ambiguous":
                ambiguous_count += 1
            else:
                unknown_count += 1

            resolved_summary: ResolvedIngredientSummary | None = None
            analyzed_claims: list[AnalyzedClaim] = []

            if resolution.ingredient is not None:
                ing = resolution.ingredient
                resolved_summary = ResolvedIngredientSummary(
                    id=ing.id,
                    canonical_inci=ing.canonical_inci,
                    synonyms=ing.synonyms,
                    identifiers=ing.identifiers,
                    functions=ing.functions,
                    plain_summary=ing.plain_summary,
                    version=ing.version,
                )
                analyzed_claims = assess_claims(
                    self._repo.get_reviewed_claims_for_ingredient(ing.id), request.product_context
                )
                referenced_source_ids.update(claim.source_id for claim in analyzed_claims)
                uncertainty_notes = assessment_notes(
                    ing, analyzed_claims, request.product_context, token.normalized_text,
                    token.detected_nano_qualifier,
                )
            elif resolution.match_status == "ambiguous":
                uncertainty_notes = [
                    "Ambiguous or unconfirmed ingredient name — confirm the intended INCI entry "
                    "above to view reviewed scientific claims."
                ]
            else:
                uncertainty_notes = [
                    "Not yet present in LabelLens's reviewed knowledge base. No safety or "
                    "functional claims are inferred without verified primary sources."
                ]

            analyzed_entries.append(
                AnalyzedEntry(
                    position=token.position,
                    original_text=token.original_text,
                    normalized_text=token.normalized_text,
                    detected_nano_qualifier=token.detected_nano_qualifier,
                    is_duplicate=token.is_duplicate,
                    first_occurrence_position=token.first_occurrence_position,
                    match_status=resolution.match_status,
                    matched_via=resolution.matched_via,
                    user_confirmed=resolution.user_confirmed,
                    canonical_ingredient=resolved_summary,
                    ambiguous_candidates=list(resolution.ambiguous_candidates),
                    clarification_note=resolution.clarification_note,
                    claims=analyzed_claims,
                    uncertainty_notes=uncertainty_notes,
                )
            )

        global_limitations = list(_GLOBAL_LIMITATIONS_BASE)
        if request.product_context.category == "sunscreen":
            global_limitations.append(
                "Sunscreen note: Real-world UV protection depends on validated finished-product "
                "SPF/UVA testing and proper application thickness (2 mg/cm²), which cannot be "
                "calculated from an ingredient list."
            )

        coverage = CoverageSummary(
            total_entries=len(parsed_tokens),
            unique_entries=len(parsed_tokens) - duplicate_count,
            recognized_entries=exact_count + synonym_count,
            exact_matches=exact_count,
            synonym_matches=synonym_count,
            ambiguous_matches=ambiguous_count,
            unknown_entries=unknown_count,
            duplicates_detected=duplicate_count,
        )

        sources_map = self._repo.get_sources_by_ids(referenced_source_ids)

        return AnalyzeResponse(
            analysis_id=uuid4(),
            knowledge_base_version=self._repo.get_kb_version(),
            reviewed_ingredient_count=self._repo.count_reviewed_ingredients(),
            product_context=request.product_context,
            coverage_summary=coverage,
            global_limitations=global_limitations,
            entries=analyzed_entries,
            sources=sources_map,
        )
