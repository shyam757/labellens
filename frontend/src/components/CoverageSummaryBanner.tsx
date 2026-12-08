import { Info } from 'lucide-react';
import type { CoverageSummary, ProductContextPayload } from '../types/api';

interface CoverageSummaryBannerProps {
  coverage: CoverageSummary;
  productContext: ProductContextPayload;
  kbVersion: string;
  globalLimitations: string[];
}

export function CoverageSummaryBanner({
  coverage,
  productContext,
  kbVersion,
  globalLimitations,
}: CoverageSummaryBannerProps) {
  return (
    <section
      aria-labelledby="coverage-heading"
      className="analyzer-workspace"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3.5">
        <div>
          <h2 id="coverage-heading" className="editorial-section-title">
            Ingredient Coverage &amp; Evidence Summary
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Context:{' '}
            <span className="font-medium capitalize text-slate-800">
              {productContext.category}
            </span>{' '}
            · {productContext.leave_on ? 'Leave-on' : 'Rinse-off'} ·{' '}
            <span className="capitalize">{productContext.product_form}</span> · Curated KB{' '}
            <span className="font-medium">{kbVersion}</span>
          </p>
        </div>
        <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-800">
          No composite safety score by design
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <p className="text-xs font-medium text-slate-600">Parsed Entries</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{coverage.total_entries}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {coverage.unique_entries} unique
            {coverage.duplicates_detected > 0
              ? ` · ${coverage.duplicates_detected} duplicate`
              : ''}
          </p>
        </div>

        <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-3.5">
          <p className="text-xs font-medium text-brand-900">Recognized</p>
          <p className="mt-1 text-2xl font-semibold text-brand-800">
            {coverage.recognized_entries}
          </p>
          <p className="mt-0.5 text-[11px] text-brand-700">
            {coverage.exact_matches} exact · {coverage.synonym_matches} synonym
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
          <p className="text-xs font-medium text-amber-900">Needs Confirmation</p>
          <p className="mt-1 text-2xl font-semibold text-amber-800">
            {coverage.ambiguous_matches}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-800">
            Ambiguous or close spelling
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <p className="text-xs font-medium text-slate-700">Unmatched</p>
          <p className="mt-1 text-2xl font-semibold text-slate-800">
            {coverage.unknown_entries}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            No reviewed match
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-slate-800">
              What an ingredient list alone cannot tell you
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
              {globalLimitations.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
