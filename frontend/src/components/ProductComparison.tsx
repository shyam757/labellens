import { useEffect, useRef, useState } from 'react';
import { GitCompareArrows } from 'lucide-react';
import { analyzeIngredients } from '../api/client';
import type { AnalyzeRequest, AnalyzeResponse, ProductForm } from '../types/api';
import { formatFunctionLabel } from '../utils/formatters';

const emptyProduct = (): AnalyzeRequest => ({
  ingredients_text: '',
  product_context: { category: 'skincare', product_form: 'cream', leave_on: true },
});

const forms: ProductForm[] = ['cream', 'lotion', 'gel', 'serum', 'stick', 'cleanser', 'spray', 'powder'];

function summarize(result: AnalyzeResponse) {
  const ingredients = new Map(result.entries.flatMap(({ canonical_ingredient: ingredient }) =>
    ingredient ? [[ingredient.id, ingredient] as const] : []));
  const withEvidence = new Set(result.entries.flatMap(entry =>
    entry.canonical_ingredient && entry.claims.some(claim => claim.applies_directly_to_context)
      ? [entry.canonical_ingredient.id] : []));
  return {
    ingredients,
    withEvidence,
    functions: new Set([...ingredients.values()].flatMap(ingredient => ingredient.functions)),
    unresolved: [...new Set(result.entries
      .filter(entry => !entry.canonical_ingredient)
      .map(entry => entry.original_text))],
  };
}

function ProductInput({ title, value, onChange }: {
  title: string;
  value: AnalyzeRequest;
  onChange: (next: AnalyzeRequest) => void;
}) {
  const updateContext = (fields: Partial<AnalyzeRequest['product_context']>) => {
    onChange({ ...value, product_context: { ...value.product_context, ...fields } });
  };
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <legend className="px-1 text-sm font-semibold text-brand-900">{title}</legend>
      <label className="block text-sm text-slate-800">
        {title} ingredients
        <textarea
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          rows={4} maxLength={10000} required value={value.ingredients_text}
          onChange={event => onChange({
            ingredients_text: event.target.value,
            product_context: { ...value.product_context, known_concentrations: undefined },
          })}
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-xs text-slate-700">
          Category
          <select className="mt-1 block w-full rounded border border-slate-300 p-1.5"
            value={value.product_context.category}
            onChange={event => updateContext({ category: event.target.value as 'sunscreen' | 'skincare' })}>
            <option value="skincare">Skincare</option><option value="sunscreen">Sunscreen</option>
          </select>
        </label>
        <label className="text-xs text-slate-700">
          Form
          <select className="mt-1 block w-full rounded border border-slate-300 p-1.5 capitalize"
            value={value.product_context.product_form}
            onChange={event => updateContext({ product_form: event.target.value as ProductForm })}>
            {forms.map(form => <option key={form}>{form}</option>)}
          </select>
        </label>
        <label className="text-xs text-slate-700">
          Application
          <select className="mt-1 block w-full rounded border border-slate-300 p-1.5"
            value={value.product_context.leave_on ? 'leave_on' : 'rinse_off'}
            onChange={event => updateContext({ leave_on: event.target.value === 'leave_on' })}>
            <option value="leave_on">Leave-on</option><option value="rinse_off">Rinse-off</option>
          </select>
        </label>
      </div>
    </fieldset>
  );
}

export function ProductComparison({ current, avoidance }: {
  current?: AnalyzeRequest;
  avoidance: readonly string[];
}) {
  const [left, setLeft] = useState(emptyProduct);
  const [right, setRight] = useState(emptyProduct);
  const [results, setResults] = useState<[AnalyzeResponse, AnalyzeResponse] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  function update(setter: (value: AnalyzeRequest) => void, value: AnalyzeRequest) {
    setter(value);
    setResults(null);
    setError('');
  }

  async function compare() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    setResults(null);
    try {
      const pair = await Promise.all([
        analyzeIngredients(left, controller.signal), analyzeIngredients(right, controller.signal),
      ]);
      if (pair[0].knowledge_base_version !== pair[1].knowledge_base_version) {
        throw new Error('The evidence library changed during comparison. Compare both labels again.');
      }
      if (!controller.signal.aborted) setResults(pair);
    } catch (reason) {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : 'Both labels could not be analyzed.');
        controller.abort();
      }
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }

  const summaries = results?.map(summarize);
  const [first, second] = summaries ?? [];
  const shared = first && second
    ? [...first.ingredients.values()].filter(ingredient => second.ingredients.has(ingredient.id)) : [];
  const commonFunctions = first && second
    ? [...first.functions].filter(role => second.functions.has(role)).map(formatFunctionLabel) : [];

  return (
    <section id="compare" aria-labelledby="compare-heading" className="analyzer-workspace space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="compare-heading" className="editorial-section-title">Compare two products</h2>
        {current && <button type="button" className="editorial-secondary" disabled={busy}
          onClick={() => update(setLeft, current)}>Use latest analysis for Product A</button>}
      </div>
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); void compare(); }}>
        <fieldset disabled={busy} className="grid gap-4 md:grid-cols-2">
          <ProductInput title="Product A" value={left} onChange={value => update(setLeft, value)} />
          <ProductInput title="Product B" value={right} onChange={value => update(setRight, value)} />
        </fieldset>
        <button type="submit" className="editorial-primary" disabled={busy || !left.ingredients_text.trim() || !right.ingredients_text.trim()}>
          <GitCompareArrows size={16} aria-hidden="true" /> {busy ? 'Comparing…' : 'Compare products'}
        </button>
      </form>
      {error && <p role="alert" className="text-sm text-amber-900">{error}</p>}
      {summaries && (
        <div className="space-y-4" aria-live="polite">
          <div className="space-y-2 rounded-xl bg-brand-50 p-4 text-sm">
            <h3 className="font-semibold text-brand-900">Shared reviewed ingredients</h3>
            <p translate={shared.length > 0 ? 'no' : undefined} className={shared.length > 0 ? 'notranslate' : undefined}>
              {shared.map(ingredient => ingredient.canonical_inci).join(', ') || 'No shared reviewed ingredients found.'}
            </p>
            <h3 className="font-semibold text-brand-900">Shared ingredient functions</h3>
            <p>{commonFunctions.join(', ') || 'No shared reviewed functions found.'}</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {summaries.map((item, index) => {
              const other = summaries[1 - index];
              const unique = [...item.ingredients.values()].filter(ingredient => !other.ingredients.has(ingredient.id));
              const flags = [...item.ingredients.values()]
                .filter(ingredient => avoidance.includes(ingredient.id)).map(ingredient => ingredient.canonical_inci);
              return (
                <article key={index} className="min-w-0 space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm [overflow-wrap:anywhere]">
                  <h3 className="font-semibold text-brand-900">Product {index === 0 ? 'A' : 'B'}</h3>
                  <p>{item.withEvidence.size} of {item.ingredients.size} reviewed matches have evidence for the selected use.</p>
                  <p><strong>Reviewed ingredients unique to this list</strong> · {unique.map(i => i.canonical_inci).join(', ') || 'None'}</p>
                  <p><strong>Unresolved label entries</strong> · {item.unresolved.join(', ') || 'None'}</p>
                  {avoidance.length > 0 && <p><strong>Your avoidance list</strong> · {flags.join(', ') || 'No confirmed matches'}</p>}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
