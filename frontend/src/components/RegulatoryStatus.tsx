import { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { ApiClientError, fetchRegulatoryReferences } from '../api/client';
import type { AnalyzeRequest } from '../types/api';
import type {
  Jurisdiction, RegulatoryResponse, RegulatorySource, UnverifiedReason,
} from '../types/regulatory';

const marketNames: Record<Jurisdiction, string> = {
  EU: 'European Union',
  US: 'United States',
  IN: 'India',
};

const reasonMessages: Record<UnverifiedReason, string> = {
  no_record: 'This catalog has no reviewed rule for this ingredient in the selected market.',
  unresolved: 'This label entry could not be linked to a reviewed regulatory reference.',
  outside_scope: 'The reviewed rule covers a different product type, form, or use.',
  stale: 'The source is due for another review.',
  not_effective: 'There is no active reviewed version as of this date.',
};

type LoadState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; report: RegulatoryResponse }
  | { status: 'error'; message: string; canRetry: boolean };

function SourceCitation({ source }: { source: RegulatorySource }) {
  return (
    <>
      <a href={source.source_url} target="_blank" rel="noreferrer"
        className="font-medium text-brand-800 underline underline-offset-2">
        {source.title} · {source.reference}
        <ExternalLink className="ml-1 inline" size={13} aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <p className="mt-1 text-xs text-slate-600">
        Effective <time dateTime={source.effective_date}>{source.effective_date}</time>
        {' · Checked '}<time dateTime={source.last_checked_date}>{source.last_checked_date}</time>
      </p>
    </>
  );
}

export function RegulatoryStatus({ request, knowledgeBaseVersion }: {
  request: AnalyzeRequest;
  knowledgeBaseVersion: string;
}) {
  const [market, setMarket] = useState<Jurisdiction | ''>('');
  const [state, setState] = useState<LoadState>({ status: 'idle' });
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function load(nextMarket: Jurisdiction | '') {
    pending.current?.abort();
    setMarket(nextMarket);
    if (!nextMarket) {
      setState({ status: 'idle' });
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setState({ status: 'loading' });
    try {
      const report = await fetchRegulatoryReferences({
        jurisdiction: nextMarket, analysis: request, knowledge_base_version: knowledgeBaseVersion,
      }, controller.signal);
      if (!controller.signal.aborted) setState({ status: 'ready', report });
    } catch (error) {
      if (controller.signal.aborted) return;
      const canRetry = !(error instanceof ApiClientError && error.status === 409);
      setState({
        status: 'error',
        message: canRetry
          ? 'Regulatory references could not be loaded. Try again.'
          : 'The ingredient library has changed. Analyze the label again to refresh the references.',
        canRetry,
      });
    }
  }

  return (
    <section className="analyzer-workspace" aria-labelledby="regulatory-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="editorial-section-title" id="regulatory-heading">Regulatory references</h2>
        <label className="grid max-w-full gap-1 text-xs font-semibold text-slate-700">
          Reference market
          <select className="max-w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
            value={market} onChange={(event) => void load(event.target.value as Jurisdiction | '')}>
            <option value="">Choose a market</option>
            {Object.entries(marketNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-2 text-sm text-slate-700">
        Browse selected ingredient rules for the product type you chose. A label alone cannot establish
        finished-product compliance or safety.
      </p>
      <div role="status" className="text-sm text-slate-700">
        {state.status === 'loading' && <p className="mt-3">Loading regulatory references…</p>}
        {state.status === 'ready' && (
          <p className="mt-3">
            {marketNames[state.report.jurisdiction]} · Catalog {state.report.catalog_version} · As of{' '}
            <time dateTime={state.report.as_of}>{state.report.as_of}</time>
          </p>
        )}
      </div>
      {state.status === 'error' && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-slate-700">{state.message}</p>
          {state.canRetry && (
            <button type="button" className="editorial-secondary" onClick={() => void load(market)}>
              Retry references
            </button>
          )}
        </div>
      )}
      {state.status === 'ready' && (
        <>
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
            {state.report.framework ? (
              <>
                <SourceCitation source={state.report.framework} />
                <p className="mt-2">{state.report.framework.conditions}</p>
              </>
            ) : 'Market overview: Unverified / Not Checked'}
          </div>
          <ul className="mt-3 divide-y divide-slate-200 text-sm text-slate-700">
            {state.report.entries.map((entry) => (
              <li className="break-words py-3" key={entry.position}>
                <h3 translate="no" className="notranslate font-semibold text-slate-900">{entry.ingredient_name}</h3>
                {entry.state === 'unverified' ? (
                  <>
                    <p className="mt-1 font-medium">Unverified / Not Checked</p>
                    {entry.reason && <p className="mt-1">{reasonMessages[entry.reason]}</p>}
                  </>
                ) : (
                  <>
                    {entry.match_basis === 'exact_regulatory_name' && (
                      <p className="mt-1">Matched to the name printed in the rule.</p>
                    )}
                    {entry.rules.map((rule) => (
                      <div key={rule.rule_id} className="mt-2 space-y-1">
                        {rule.max_concentration_pct !== null && (
                          <p>Published maximum <strong>{rule.max_concentration_pct}%</strong>{' '}
                            {rule.concentration_basis}.</p>
                        )}
                        <p>{rule.conditions}</p>
                        <SourceCitation source={rule} />
                      </div>
                    ))}
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
