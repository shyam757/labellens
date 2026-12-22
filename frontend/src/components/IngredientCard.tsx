import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
} from 'lucide-react';
import type { AnalyzedClaim, AnalyzedEntry, EvidenceSource } from '../types/api';
import {
  formatEvidenceStrength,
  formatFunctionLabel,
  formatRouteLabel,
  shortSourceCitation,
} from '../utils/formatters';

export interface SelectedCitation {
  ingredientName: string;
  claim: AnalyzedClaim;
  source: EvidenceSource;
}

interface IngredientCardProps {
  entry: AnalyzedEntry;
  sources: Record<string, EvidenceSource>;
  expanded: boolean;
  onToggleExpand: () => void;
  onOpenCitation: (selection: SelectedCitation, opener: HTMLButtonElement) => void;
  onConfirmResolution: (normalizedText: string, targetIngredientId: string) => void;
  isReanalyzing: boolean;
}

function getStatusBadge(entry: AnalyzedEntry): {
  label: string;
  className: string;
} {
  if (entry.user_confirmed && entry.match_status !== 'unknown') {
    return {
      label: 'Confirmed by You',
      className: 'bg-brand-50 text-brand-800 ring-brand-200',
    };
  }
  switch (entry.match_status) {
    case 'exact_match':
      return {
        label: 'Exact INCI Match',
        className: 'bg-brand-50 text-brand-800 ring-brand-200',
      };
    case 'synonym_match':
      return {
        label: 'Verified Synonym',
        className: 'bg-sky-50 text-sky-800 ring-sky-200',
      };
    case 'ambiguous':
      return {
        label: 'Needs Confirmation',
        className: 'bg-amber-50 text-amber-900 ring-amber-300',
      };
    case 'unknown':
      return {
        label: 'Unmatched',
        className: 'bg-slate-100 text-slate-700 ring-slate-300',
      };
  }
}

const contextLabels: Record<NonNullable<AnalyzedClaim['context_status']>, string> = {
  matching_context: 'Matches selected use',
  general: 'General evidence',
  different_route: 'Different exposure route',
  different_application: 'Different application mode',
  different_form: 'Different product form',
  different_category: 'Different product category',
  in_vitro: 'Lab study · indirect evidence',
};

interface ClaimGroupSectionProps {
  title: string;
  subtitle: string;
  claims: AnalyzedClaim[];
  sources: Record<string, EvidenceSource>;
  ingredientName: string;
  onOpenCitation: (selection: SelectedCitation, opener: HTMLButtonElement) => void;
}

function ClaimGroupSection({
  title,
  subtitle,
  claims,
  sources,
  ingredientName,
  onOpenCitation,
}: ClaimGroupSectionProps) {
  if (claims.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
          {title}
        </h4>
        <p className="text-[11px] text-slate-500">{subtitle}</p>
      </div>

      <div className="space-y-2.5">
        {claims.map((claim) => {
          const source = sources[claim.source_id];
          const strength = formatEvidenceStrength(claim.evidence_strength);
          const contextLabel = claim.context_status
            ? contextLabels[claim.context_status]
            : claim.applies_directly_to_context ? null : 'Different exposure route';
          return (
            <div
              key={claim.id}
              className={`rounded-xl border p-3.5 ${
                !claim.applies_directly_to_context
                  ? 'border-slate-200 bg-slate-50/80'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${strength.badgeClass}`}
                >
                  {strength.label}
                </span>
                <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  Route: {formatRouteLabel(claim.exposure_route)}
                </span>
                {contextLabel && (
                  <span className="inline-flex items-center rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-900">
                    {contextLabel}
                  </span>
                )}
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-800">{claim.statement}</p>

              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-700">Limitation:</span>{' '}
                {claim.limitations}
              </p>

              {source && (
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <span className="text-[11px] text-slate-500">
                    Context: {claim.exposure_context}
                  </span>
                  <button
                    type="button"
                    onClick={(event) =>
                      onOpenCitation({
                        ingredientName,
                        claim,
                        source,
                      }, event.currentTarget)
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-800 ring-1 ring-inset ring-brand-200 transition hover:bg-brand-100"
                  >
                    <BookOpen className="h-3 w-3" aria-hidden="true" />
                    Source: {shortSourceCitation(source.authors_or_org, source.published_date)}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function IngredientCard({
  entry,
  sources,
  expanded,
  onToggleExpand,
  onOpenCitation,
  onConfirmResolution,
  isReanalyzing,
}: IngredientCardProps) {
  const badge = getStatusBadge(entry);
  const resolved = entry.canonical_ingredient;
  const isResolved = resolved !== null;

  const inhalationClaims = entry.claims.filter(
    (claim) => claim.exposure_route === 'inhalation' && claim.applies_directly_to_context
      && claim.claim_category !== 'conflicting_finding',
  );
  const conflictClaims = entry.claims.filter((claim) => claim.claim_category === 'conflicting_finding');
  const otherClaims = entry.claims.filter(
    (claim) => !inhalationClaims.includes(claim) && claim.claim_category !== 'conflicting_finding',
  );
  const exposureClaims = otherClaims.filter(
    (c) => c.claim_category === 'exposure_risk_context',
  );
  const functionAndBenefitClaims = otherClaims.filter(
    (c) => c.claim_category === 'function' || c.claim_category === 'benefit',
  );
  const hazardAndUncertaintyClaims = otherClaims.filter(
    (c) => c.claim_category === 'hazard' || c.claim_category === 'uncertainty',
  );

  return (
    <article className="rounded-2xl border border-slate-200 bg-white shadow-sm transition">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span translate="no" className="notranslate rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              #{entry.position}
            </span>
            <h3 translate="no" className="notranslate text-base font-semibold text-slate-900">{entry.original_text}</h3>
            {resolved &&
              resolved.canonical_inci.toLowerCase() !== entry.original_text.toLowerCase() && (
                <span className="text-xs font-medium text-slate-600">
                  → Canonical INCI:{' '}
                  <strong translate="no" className="notranslate text-slate-800">{resolved.canonical_inci}</strong>
                </span>
              )}
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${badge.className}`}
            >
              {badge.label}
            </span>
            {entry.detected_nano_qualifier && (
              <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
                Nano form noted
              </span>
            )}
            {entry.is_duplicate && entry.first_occurrence_position !== null && (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Duplicate of #{entry.first_occurrence_position}
              </span>
            )}
          </div>

          {resolved && (
            <>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {resolved.functions.map((fn) => (
                  <span
                    key={fn}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                  >
                    {formatFunctionLabel(fn)}
                  </span>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-slate-600">{resolved.plain_summary}</p>
            </>
          )}

          {entry.match_status === 'unknown' && (
            <p className="flex items-center gap-1.5 text-xs text-slate-600">
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              {entry.uncertainty_notes[0]}
            </p>
          )}
        </div>

        {isResolved && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggleExpand}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <span>{expanded ? 'Hide evidence' : `View evidence (${entry.claims.length})`}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {entry.match_status === 'ambiguous' && (
        <div className="border-t border-amber-200 bg-amber-50/50 px-4 py-4 sm:px-5">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
            <div className="flex-1 space-y-2.5">
              <p className="text-xs leading-relaxed text-amber-950">
                {entry.clarification_note}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {entry.ambiguous_candidates.map((cand) =>
                  cand.ingredient_id ? (
                    <button
                      key={`${cand.ingredient_id}-${cand.canonical_inci}`}
                      type="button"
                      disabled={isReanalyzing}
                      onClick={() =>
                        onConfirmResolution(entry.normalized_text, cand.ingredient_id!)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Confirm as <span translate="no" className="notranslate">{cand.canonical_inci}</span></span>
                    </button>
                  ) : (
                    <span
                      key={cand.canonical_inci}
                      className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                    >
                      Other distinct INCI: <strong translate="no" className="notranslate">{cand.canonical_inci}</strong>
                    </span>
                  ),
                )}
                <button
                  type="button"
                  disabled={isReanalyzing}
                  onClick={() => onConfirmResolution(entry.normalized_text, '__unknown__')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Keep as printed
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isResolved && expanded && resolved && (
        <div className="space-y-5 border-t border-slate-100 bg-slate-50/40 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-slate-600">
            {entry.matched_via && (
              <span>
                <strong className="font-medium text-slate-700">Matched via:</strong>{' '}
                {entry.matched_via}
              </span>
            )}
            {resolved.identifiers.cas_number && (
              <span>
                <strong className="font-medium text-slate-700">CAS:</strong>{' '}
                <span translate="no" className="notranslate">{resolved.identifiers.cas_number}</span>
              </span>
            )}
            {resolved.identifiers.pubchem_cid && (
              <span>
                <strong className="font-medium text-slate-700">PubChem CID:</strong>{' '}
                <span translate="no" className="notranslate">{resolved.identifiers.pubchem_cid}</span>
              </span>
            )}
            {resolved.synonyms.length > 0 && (
              <span>
                <strong className="font-medium text-slate-700">Common synonyms:</strong>{' '}
                <span translate="no" className="notranslate">{resolved.synonyms.join(', ')}</span>
              </span>
            )}
          </div>

          <ClaimGroupSection
            title="Inhalation evidence for this form"
            subtitle="These sources discuss breathing in airborne particles or droplets."
            claims={inhalationClaims}
            sources={sources}
            ingredientName={resolved.canonical_inci}
            onOpenCitation={onOpenCitation}
          />

          <ClaimGroupSection
            title="Exposure-Specific Safety & Risk Context"
            subtitle="Evaluated under cosmetic application conditions, concentration limits, and route"
            claims={exposureClaims}
            sources={sources}
            ingredientName={resolved.canonical_inci}
            onOpenCitation={onOpenCitation}
          />

          <ClaimGroupSection
            title="Formulation Function & Documented Benefits"
            subtitle="Ingredient roles and findings under the conditions studied"
            claims={functionAndBenefitClaims}
            sources={sources}
            ingredientName={resolved.canonical_inci}
            onOpenCitation={onOpenCitation}
          />

          <ClaimGroupSection
            title="Conflicting findings"
            subtitle="Check the conditions and source for each finding."
            claims={conflictClaims}
            sources={sources}
            ingredientName={resolved.canonical_inci}
            onOpenCitation={onOpenCitation}
          />

          <ClaimGroupSection
            title="Intrinsic Hazard & Route-Specific Findings"
            subtitle="Hazard and uncertainty under the conditions studied"
            claims={hazardAndUncertaintyClaims}
            sources={sources}
            ingredientName={resolved.canonical_inci}
            onOpenCitation={onOpenCitation}
          />

          {entry.uncertainty_notes.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
              <h4 className="text-xs font-semibold text-slate-800">
                Missing Information &amp; Applicability Limits
              </h4>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-600">
                {entry.uncertainty_notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
