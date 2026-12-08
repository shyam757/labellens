import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronDown } from 'lucide-react';
import { ApiClientError, explainIngredients } from '../api/client';
import type { AnalyzeRequest, AnalyzeResponse, ExplainResponse } from '../types/api';
import { formatRouteLabel, shortSourceCitation } from '../utils/formatters';
import type { SelectedCitation } from './IngredientCard';

interface SummaryProps {
  request: AnalyzeRequest;
  result: AnalyzeResponse;
  onOpenCitation: (citation: SelectedCitation, opener: HTMLButtonElement) => void;
}

const modeLabel = {
  curated: 'Curated summary',
  ai: 'AI-assisted summary',
  insufficient: 'Insufficient evidence',
  abstained: 'Question outside scope',
};

const questions = ['What does it do?', 'What evidence applies here?'];

function attachCitations(response: ExplainResponse, result: AnalyzeResponse) {
  return response.bullets.map((bullet) => {
    const entry = result.entries.find((item) => item.claims.some((claim) => claim.id === bullet.claim_id));
    const claim = entry?.claims.find((item) => item.id === bullet.claim_id);
    const ingredientName = entry?.canonical_ingredient?.canonical_inci;
    if (!claim || !ingredientName || !bullet.source_ids.length) throw new Error('Missing reviewed claim');
    const citations = bullet.source_ids.map((id) => {
      const source = result.sources[id];
      if (!source || id !== claim.source_id) throw new Error('Missing reviewed citation');
      return { claim, source, ingredientName };
    });
    return { ...bullet, citations };
  });
}

export function PlainLanguageSummary({ request, result, onOpenCitation }: SummaryProps) {
  const [expanded, setExpanded] = useState(false);
  const [ingredient, setIngredient] = useState('');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<{
    mode: ExplainResponse['mode'];
    message: string;
    bullets: ReturnType<typeof attachCitations>;
  } | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function load(selectedIngredient: string, selectedQuestion: string) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setIngredient(selectedIngredient);
    setQuestion(selectedQuestion);
    setLoading(true);
    setError('');
    setAnswer(null);
    try {
      const response = await explainIngredients({
        analysis: request,
        knowledge_base_version: result.knowledge_base_version,
        ingredient_id: selectedIngredient || undefined,
        question: selectedQuestion || undefined,
      }, controller.signal);
      if (!controller.signal.aborted) {
        setAnswer({ ...response, bullets: attachCitations(response, result) });
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof ApiClientError && err.status === 409
          ? 'The evidence records have changed. Analyze the label again to refresh its sources.'
          : 'The summary could not be loaded. You can still browse the ingredient cards below.');
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const ingredients = new Map<string, string>();
  for (const { canonical_ingredient: item } of result.entries) {
    if (item) ingredients.set(item.id, item.canonical_inci);
  }

  return (
    <section className="analyzer-workspace" aria-labelledby="summary-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="editorial-section-title" id="summary-heading">Plain-language summary</h2>
        <button type="button" className="editorial-secondary" aria-expanded={expanded}
          aria-controls="summary-content" onClick={() => {
            setExpanded(!expanded);
            if (!expanded && !answer && !loading && !error) void load(ingredient, question);
          }}>
          {expanded ? 'Hide summary' : 'Show summary'}
          <ChevronDown size={16} className={expanded ? 'rotate-180' : ''} aria-hidden="true" />
        </button>
      </div>
      <div id="summary-content" hidden={!expanded} className="mt-4 space-y-4 border-t border-slate-200 pt-4">
        {ingredients.size > 0 && (
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid max-w-full gap-1 text-xs font-semibold text-slate-700">
              Ingredient focus
              <select className="min-w-0 max-w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
                value={ingredient} onChange={(event) => void load(event.target.value, question)}>
                <option value="">All matched ingredients</option>
                {Array.from(ingredients, ([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            {questions.map((prompt) => (
              <button key={prompt} type="button" aria-pressed={question === prompt}
                className="rounded-lg border border-brand-200 px-3 py-2 text-xs font-medium text-brand-800 hover:bg-brand-50 aria-pressed:bg-brand-100"
                onClick={() => void load(ingredient, prompt)}>
                {prompt}
              </button>
            ))}
          </div>
        )}
        <div role="status" className="text-sm text-slate-700">
          {loading && 'Loading summary…'}
          {answer && (
            <>
              <span className="inline-block rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
                {modeLabel[answer.mode]}
              </span>
              <p className="mt-2">{answer.message}</p>
            </>
          )}
        </div>
        {error && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-slate-700">{error}</p>
            <button type="button" className="editorial-secondary" onClick={() => void load(ingredient, question)}>
              Try again
            </button>
          </div>
        )}
        {answer && answer.bullets.length > 0 && (
          <ul className="space-y-3">
            {answer.bullets.map((bullet) => (
              <li key={bullet.claim_id} className="rounded-xl border border-brand-200 bg-brand-50/40 p-4">
                <p className="mb-1 text-xs font-medium text-brand-800">
                  {formatRouteLabel(bullet.citations[0].claim.exposure_route)}
                </p>
                <p className="text-sm font-medium leading-relaxed text-slate-900">{bullet.text}</p>
                {bullet.exposure_context && (
                  <p className="mt-2 text-xs text-slate-700"><strong>Studied use</strong> · <span>{bullet.exposure_context}</span></p>
                )}
                <p className="mt-1 text-xs leading-relaxed text-slate-700"><strong>Limitation</strong> · <span>{bullet.limitations}</span></p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {bullet.citations.map((citation) => (
                    <button type="button" key={citation.source.id}
                      onClick={(event) => onOpenCitation(citation, event.currentTarget)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-800 ring-1 ring-inset ring-brand-200 hover:bg-brand-50">
                      <BookOpen size={14} aria-hidden="true" />
                      {shortSourceCitation(citation.source.authors_or_org, citation.source.published_date)}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
