import { useEffect, useRef } from 'react';
import { ExternalLink, FileCheck2, X } from 'lucide-react';
import type { SelectedCitation } from './IngredientCard';
import {
  formatEvidenceStrength,
  formatRouteLabel,
  resolveSourceHref,
} from '../utils/formatters';

interface EvidenceDrawerProps {
  selection: SelectedCitation | null;
  opener: HTMLElement | null;
  onClose: () => void;
}

export function EvidenceDrawer({ selection, opener, onClose }: EvidenceDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const sourceLinkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!selection || !dialog) return;
    dialog.showModal();
    closeButtonRef.current?.focus();

    return () => {
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, [selection, opener]);

  function closeDrawer() {
    dialogRef.current?.close();
    onClose();
  }

  if (!selection) return null;

  const { ingredientName, claim, source } = selection;
  const strength = formatEvidenceStrength(claim.evidence_strength);
  const href = resolveSourceHref(source.url_or_doi);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="evidence-drawer-title"
      aria-modal="true"
      className="evidence-panel h-dvh w-full max-w-lg overflow-hidden p-0 shadow-2xl"
      onCancel={(event) => { event.preventDefault(); closeDrawer(); }}
      onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeDrawer();
        }
        if (event.key !== 'Tab') return;
        const first = closeButtonRef.current;
        const last = sourceLinkRef.current;
        if (event.shiftKey && event.target === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && event.target === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-3 border-b border-brand-200 bg-brand-50 px-5 py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
              <FileCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p translate="no" className="notranslate text-xs font-medium text-brand-700">
                {ingredientName}
              </p>
              <h2 id="evidence-drawer-title" className="evidence-title">
                Verified Evidence &amp; Source Audit
              </h2>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeDrawer}
            aria-label="Close evidence drawer"
            className="inline-grid size-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div tabIndex={0} role="region" aria-label="Evidence details"
          className="evidence-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 text-sm">
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${strength.badgeClass}`}
              >
                {strength.label}
              </span>
              <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-inset ring-slate-200">
                Route: {formatRouteLabel(claim.exposure_route)}
              </span>
            </div>

            <p className="pt-1 text-sm font-medium leading-relaxed text-slate-900">
              {claim.statement}
            </p>
            <p className="text-slate-600">
              <strong className="font-semibold text-slate-700">Applicable context:</strong>{' '}
              {claim.exposure_context}
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                Supporting Source Summary / Passage
              </h3>
              <p className="mt-1 rounded-xl border border-slate-200 bg-white p-3.5 leading-relaxed text-slate-700">
                {claim.supporting_passage}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                Why This Evidence Grade Was Assigned
              </h3>
              <p className="mt-1 leading-relaxed text-slate-600">{claim.evidence_rationale}</p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                Applicability Limits &amp; Caveats
              </h3>
              <p className="mt-1 leading-relaxed text-slate-600">{claim.limitations}</p>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-brand-200 bg-brand-50/40 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-brand-900">
              Primary Reference Metadata
            </h3>
            <p className="text-sm font-semibold leading-snug text-slate-900">{source.title}</p>
            <dl className="grid grid-cols-1 gap-1.5 text-slate-700 sm:grid-cols-2">
              <div>
                <dt className="text-[11px] text-slate-500">Author / Organization</dt>
                <dd className="font-medium">{source.authors_or_org}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Published / Adopted</dt>
                <dd className="font-medium">{source.published_date}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Source Type</dt>
                <dd className="font-medium capitalize">{source.source_type.replace(/_/g, ' ')}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500">Curator Verified Date</dt>
                <dd className="font-medium">{source.accessed_date}</dd>
              </div>
            </dl>
            <p className="text-[11px] text-slate-500">
              Usage &amp; rights: {source.license_or_usage_rights}
            </p>

            <div className="pt-1">
              <a
                ref={sourceLinkRef}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
              >
                <span>Open Verified Source / DOI</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
