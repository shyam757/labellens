import { BookOpen } from 'lucide-react';
import type { AnalyzeResponse } from '../types/api';
import { formatRouteLabel } from '../utils/formatters';
import type { SelectedCitation } from './IngredientCard';

export function AdverseEffects({ result, onOpenCitation }: {
  result: AnalyzeResponse;
  onOpenCitation: (selection: SelectedCitation, opener: HTMLButtonElement) => void;
}) {
  const seen = new Set<string>();
  const effects: SelectedCitation[] = [];
  for (const entry of result.entries) {
    if (!entry.canonical_ingredient) continue;
    for (const claim of entry.claims) {
      const source = result.sources[claim.source_id];
      if (claim.claim_category !== 'hazard' || !claim.applies_directly_to_context
        || !source || seen.has(claim.id)) continue;
      seen.add(claim.id);
      effects.push({ ingredientName: entry.canonical_ingredient.canonical_inci, claim, source });
    }
  }

  return (
    <details className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" open={effects.length > 0}>
      <summary className="cursor-pointer text-base font-semibold text-slate-900">Possible adverse effects</summary>
      <p className="mt-2 text-sm text-slate-700">
        A label can flag studied effects. The chance of a reaction depends on the amount, formulation,
        exposure and your sensitivities.
      </p>
      {effects.length > 0 ? (
        <ul className="mt-3 space-y-3">
          {effects.map((effect) => (
            <li key={effect.claim.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <p className="font-semibold text-slate-900">{effect.ingredientName}</p>
              <p className="mt-1 text-slate-800">{effect.claim.statement}</p>
              <p className="mt-1 text-xs text-slate-700">
                {formatRouteLabel(effect.claim.exposure_route)} · {effect.claim.limitations}
              </p>
              <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 underline"
                onClick={(event) => onOpenCitation(effect, event.currentTarget)}>
                <BookOpen size={14} aria-hidden="true" /> Evidence for {effect.ingredientName}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-700">
          The reviewed catalog returned no hazard findings that match the selected use. Check the individual
          ingredient cards for other routes, incomplete evidence and unmatched names.
        </p>
      )}
    </details>
  );
}
