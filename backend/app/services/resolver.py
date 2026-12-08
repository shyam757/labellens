"""Deterministic ingredient resolver with strict exact, synonym, ambiguous, and unknown states.

Scientific integrity guarantees:
- Exact canonical INCI and verified synonyms resolve deterministically.
- Umbrella aliases (e.g. `Vitamin E`, `Hyaluronic Acid`) and close spelling candidates
  (e.g. `Glycerinn`) NEVER auto-resolve silently — they return `match_status="ambiguous"`
  until explicitly confirmed by the user via `confirmed_resolutions`.
- Parenthetical dual labels such as `CI 77891 (Titanium Dioxide)` resolve cleanly when
  unambiguous, or surface candidates when conflicting.
"""

from dataclasses import dataclass
from difflib import SequenceMatcher

from app.repositories.base import IngredientRepository
from app.schemas.analyze import AmbiguousCandidate, MatchStatus
from app.schemas.knowledge import AmbiguousAliasEntry, Ingredient, normalize_lookup_key
from app.services.parser import ParsedIngredientToken

_SPELLING_SIMILARITY_THRESHOLD = 0.84
_MIN_LENGTH_FOR_SPELLING_CANDIDATE = 5


@dataclass(frozen=True, slots=True)
class ResolutionResult:
    """Outcome of resolving a single parsed ingredient token."""

    match_status: MatchStatus
    ingredient: Ingredient | None = None
    matched_via: str | None = None
    user_confirmed: bool = False
    ambiguous_candidates: tuple[AmbiguousCandidate, ...] = ()
    clarification_note: str | None = None


class IngredientResolver:
    """Deterministic lookup and ambiguity detector over an `IngredientRepository`."""

    def __init__(self, repository: IngredientRepository) -> None:
        self._repo = repository
        self._ingredients_by_id: dict[str, Ingredient] = {}
        self._canonical_index: dict[str, Ingredient] = {}
        self._synonym_index: dict[str, tuple[Ingredient, str]] = {}
        self._all_known_terms: list[tuple[str, str, Ingredient]] = []

        for ing in repository.list_reviewed_ingredients():
            self._ingredients_by_id[ing.id] = ing
            canon_key = normalize_lookup_key(ing.canonical_inci)
            self._canonical_index[canon_key] = ing
            self._all_known_terms.append((canon_key, ing.canonical_inci, ing))

            for syn in ing.synonyms:
                syn_key = normalize_lookup_key(syn)
                self._synonym_index[syn_key] = (ing, syn)
                self._all_known_terms.append((syn_key, syn, ing))

        self._ambiguous_index: dict[str, AmbiguousAliasEntry] = {
            normalize_lookup_key(entry.alias): entry
            for entry in repository.list_ambiguous_aliases()
        }

    def resolve(
        self,
        token: ParsedIngredientToken,
        confirmed_resolutions: dict[str, str] | None = None,
    ) -> ResolutionResult:
        """Resolve a parsed token deterministically without silent fuzzy guessing."""
        confirmations = confirmed_resolutions or {}
        norm = token.normalized_text

        # A confirmation can only select a candidate we actually offered for this token.
        initial = self._resolve_name(token)
        if norm in confirmations:
            chosen_target = confirmations[norm]
            if chosen_target == "__unknown__":
                return ResolutionResult(
                    match_status="unknown",
                    matched_via="Marked as unmatched by user confirmation",
                    user_confirmed=True,
                )
            chosen_ing = self._ingredients_by_id.get(chosen_target)
            if chosen_ing is not None and any(
                candidate.ingredient_id == chosen_target
                for candidate in initial.ambiguous_candidates
            ):
                status: MatchStatus = (
                    "exact_match"
                    if normalize_lookup_key(chosen_ing.canonical_inci) == norm
                    else "synonym_match"
                )
                return ResolutionResult(
                    match_status=status,
                    ingredient=chosen_ing,
                    matched_via=f"User-confirmed resolution to {chosen_ing.canonical_inci}",
                    user_confirmed=True,
                )

        return initial

    def _resolve_name(self, token: ParsedIngredientToken) -> ResolutionResult:
        norm = token.normalized_text
        # 2. Direct canonical INCI match
        if norm in self._canonical_index:
            ing = self._canonical_index[norm]
            via = (
                "Canonical INCI name (with nano qualifier noted)"
                if token.detected_nano_qualifier
                else "Canonical INCI name"
            )
            return ResolutionResult(match_status="exact_match", ingredient=ing, matched_via=via)

        # 3. Direct verified synonym match
        if norm in self._synonym_index:
            ing, matched_syn = self._synonym_index[norm]
            return ResolutionResult(
                match_status="synonym_match",
                ingredient=ing,
                matched_via=f"Verified synonym ({matched_syn})",
            )

        # 4. Explicit curated ambiguous alias (e.g., "Vitamin E", "Hyaluronic Acid")
        if norm in self._ambiguous_index:
            return self._build_curated_ambiguous_result(self._ambiguous_index[norm])

        # 5. Parenthetical dual-name INCI pattern, e.g. `CI 77891 (Titanium Dioxide)`
        dual_result = self._try_parenthetical_dual_match(norm)
        if dual_result is not None:
            return dual_result

        # 6. Slash-separated bilingual water/INCI alias, e.g. `Aqua/Water/Eau`
        slash_result = self._try_equivalent_slash_alias(norm)
        if slash_result is not None:
            return slash_result

        # 7. Close spelling similarity check — NEVER auto-accepted; surfaced as ambiguous
        spelling_candidates = self._find_spelling_candidates(norm)
        if spelling_candidates:
            return ResolutionResult(
                match_status="ambiguous",
                ambiguous_candidates=tuple(spelling_candidates),
                clarification_note=(
                    f"'{token.original_text}' may be incomplete or misspelled. "
                    "Check the full name on your label before choosing a match, "
                    "or keep it as unmatched."
                ),
            )

        # 8. Truly unknown ingredient — kept explicitly visible
        return ResolutionResult(match_status="unknown")

    def _build_curated_ambiguous_result(
        self, entry: AmbiguousAliasEntry
    ) -> ResolutionResult:
        candidates: list[AmbiguousCandidate] = []
        for cand_id in entry.candidate_ingredient_ids:
            ing = self._ingredients_by_id.get(cand_id)
            if ing is not None:
                candidates.append(
                    AmbiguousCandidate(
                        ingredient_id=ing.id,
                        canonical_inci=ing.canonical_inci,
                        reason=f"Curated INCI candidate for '{entry.alias}'",
                    )
                )
        for other_name in entry.other_plausible_inci_names:
            candidates.append(
                AmbiguousCandidate(
                    ingredient_id=None,
                    canonical_inci=other_name,
                    reason=(
                        "Distinct INCI substance not yet in the knowledge base "
                        "(keep unmatched if meant)"
                    ),
                )
            )
        return ResolutionResult(
            match_status="ambiguous",
            ambiguous_candidates=tuple(candidates),
            clarification_note=entry.clarification_note,
        )

    def _lookup_direct_part(self, part_norm: str) -> tuple[Ingredient | None, bool]:
        """Return `(ingredient, is_canonical)` for an unambiguous sub-part, or `(None, False)`."""
        if part_norm in self._canonical_index:
            return self._canonical_index[part_norm], True
        if part_norm in self._synonym_index:
            return self._synonym_index[part_norm][0], False
        return None, False

    def _try_parenthetical_dual_match(self, norm: str) -> ResolutionResult | None:
        """Handle `Outer (Inner)` label conventions like `CI 77891 (Titanium Dioxide)`."""
        if "(" not in norm or not norm.endswith(")"):
            return None
        open_idx = norm.find("(")
        if open_idx <= 0:
            return None
        outer = norm[:open_idx].strip()
        inner = norm[open_idx + 1 : -1].strip()
        if not outer or not inner or "(" in inner or ")" in inner:
            return None

        outer_ing, _ = self._lookup_direct_part(outer)
        inner_ing, _ = self._lookup_direct_part(inner)

        if outer_ing is not None and inner_ing is not None:
            if outer_ing.id == inner_ing.id:
                return ResolutionResult(
                    match_status="synonym_match",
                    ingredient=outer_ing,
                    matched_via=f"Dual INCI/synonym notation ({outer_ing.canonical_inci})",
                )
            return ResolutionResult(
                match_status="ambiguous",
                ambiguous_candidates=(
                    AmbiguousCandidate(
                        ingredient_id=outer_ing.id,
                        canonical_inci=outer_ing.canonical_inci,
                        reason=f"Matches outer label text '{outer}'",
                    ),
                    AmbiguousCandidate(
                        ingredient_id=inner_ing.id,
                        canonical_inci=inner_ing.canonical_inci,
                        reason=f"Matches parenthetical text '{inner}'",
                    ),
                ),
                clarification_note=(
                    "Outer and parenthetical ingredient names map to two distinct substances. "
                    "Please confirm which ingredient is intended."
                ),
            )

        # Outer exact/synonym + inner known umbrella term, e.g. Tocopherol (Vitamin E)
        if outer_ing is not None and inner in self._ambiguous_index:
            amb = self._ambiguous_index[inner]
            if outer_ing.id in amb.candidate_ingredient_ids:
                return ResolutionResult(
                    match_status="synonym_match",
                    ingredient=outer_ing,
                    matched_via=f"Explicit INCI '{outer_ing.canonical_inci}' with common name note",
                )

        if inner_ing is not None and outer in self._ambiguous_index:
            amb = self._ambiguous_index[outer]
            if inner_ing.id in amb.candidate_ingredient_ids:
                return ResolutionResult(
                    match_status="synonym_match",
                    ingredient=inner_ing,
                    matched_via=f"Explicit parenthetical INCI '{inner_ing.canonical_inci}'",
                )

        return None

    def _try_equivalent_slash_alias(self, norm: str) -> ResolutionResult | None:
        """Resolve bilingual slash labels like `Aqua/Water/Eau` when all parts share one ID."""
        if "/" not in norm:
            return None
        parts = [p.strip() for p in norm.split("/") if p.strip()]
        if len(parts) < 2:
            return None

        resolved_ids: set[str] = set()
        matched_ing: Ingredient | None = None
        for part in parts:
            ing, _ = self._lookup_direct_part(part)
            if ing is None:
                return None
            resolved_ids.add(ing.id)
            matched_ing = ing

        if len(resolved_ids) == 1 and matched_ing is not None:
            return ResolutionResult(
                match_status="synonym_match",
                ingredient=matched_ing,
                matched_via=f"Equivalent multilingual INCI notation ({matched_ing.canonical_inci})",
            )
        return None

    def _find_spelling_candidates(self, norm: str) -> list[AmbiguousCandidate]:
        """Suggest close spellings or names missing a final word for confirmation."""
        if len(norm) < _MIN_LENGTH_FOR_SPELLING_CANDIDATE:
            return []

        best_by_ing_id: dict[str, tuple[float, str, Ingredient]] = {}
        for term_key, display_term, ing in self._all_known_terms:
            incomplete_name = len(norm) >= 6 and term_key.rpartition(" ")[0] == norm
            if not incomplete_name and abs(len(norm) - len(term_key)) > 3:
                continue
            ratio = 1.0 if incomplete_name else SequenceMatcher(None, norm, term_key).ratio()
            if ratio >= _SPELLING_SIMILARITY_THRESHOLD:
                prev = best_by_ing_id.get(ing.id)
                if prev is None or ratio > prev[0]:
                    best_by_ing_id[ing.id] = (ratio, display_term, ing)

        ranked = sorted(best_by_ing_id.values(), key=lambda item: item[0], reverse=True)
        return [
            AmbiguousCandidate(
                ingredient_id=ing.id,
                canonical_inci=ing.canonical_inci,
                reason=(
                    f"Possible full name: '{display_term}'"
                    if score == 1.0
                    else f"Close spelling similarity to '{display_term}' ({round(score * 100)}%)"
                ),
            )
            for score, display_term, ing in ranked[:3]
        ]
