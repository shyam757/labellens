import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ApiClientError, analyzeIngredients, fetchHealth } from './api/client';
import { AdverseEffects } from './components/AdverseEffects';
import { CoverageSummaryBanner } from './components/CoverageSummaryBanner';
import { EditorialHero } from './components/EditorialHero';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { Header, type ApiConnectionState } from './components/Header';
import { IngredientCard, type SelectedCitation } from './components/IngredientCard';
import { IngredientInputPanel } from './components/IngredientInputPanel';
import { PersonalWorkspace } from './components/PersonalWorkspace';
import { PlainLanguageSummary } from './components/PlainLanguageSummary';
import { ProductComparison } from './components/ProductComparison';
import { RegulatoryStatus } from './components/RegulatoryStatus';
import { ResultsFilterBar, type StatusFilter } from './components/ResultsFilterBar';
import { ScientificPrinciplesStrip } from './components/ScientificPrinciplesStrip';
import type { AnalyzeRequest, AnalyzeResponse, ProductContextDraft } from './types/api';
import { negotiateLocale, syncDocumentLanguage } from './utils/locale';

export default function App() {
  const [apiState, setApiState] = useState<ApiConnectionState>({ status: 'checking' });
  const [context, setContext] = useState<ProductContextDraft>({
    category: 'sunscreen',
    exposureMode: 'leave_on',
    productForm: 'cream',
  });
  const [ingredientsText, setIngredientsText] = useState('');
  const [avoidance, setAvoidance] = useState<string[]>([]);
  const [analysis, setAnalysis] = useState<{ request: AnalyzeRequest; result: AnalyzeResponse } | null>(null);
  const analysisResult = analysis?.result;
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [apiError, setApiError] = useState<{ message: string; details: string[] } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [expandedPositions, setExpandedPositions] = useState<Record<number, boolean>>({});
  const [selectedCitation, setSelectedCitation] = useState<SelectedCitation | null>(null);
  const citationOpener = useRef<HTMLButtonElement | null>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const revealResults = useRef(false);
  const analysisAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const activeLocale = negotiateLocale({
      urlLang: params.get('lang'),
      acceptLanguage: navigator.languages?.join(', ') || navigator.language,
    });
    syncDocumentLanguage(activeLocale, "LabelLens — Know what's inside.");
  }, []);

  useEffect(() => () => analysisAbortRef.current?.abort(), []);

  const openCitation = (selection: SelectedCitation, opener: HTMLButtonElement) => {
    citationOpener.current = opener;
    setSelectedCitation(selection);
  };

  useEffect(() => {
    if (isAnalyzing || !analysisResult || !revealResults.current) return;
    revealResults.current = false;
    const active = document.activeElement;
    if (active === document.body || active?.closest('#analyzer')) resultsRef.current?.focus();
  }, [analysisResult, isAnalyzing]);

  const checkBackendHealth = useCallback(async (signal?: AbortSignal) => {
    setApiState({ status: 'checking' });
    try {
      await fetchHealth(signal);
      if (!signal?.aborted) setApiState({ status: 'connected' });
    } catch {
      if (signal?.aborted) return;
      setApiState({ status: 'offline' });
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void checkBackendHealth(controller.signal);
    return () => controller.abort();
  }, [checkBackendHealth]);

  const executeAnalysis = useCallback(
    async (request: AnalyzeRequest, preserveExpansion = false) => {
      if (request.ingredients_text.trim().length === 0) {
        setValidationMessage('Paste at least one ingredient name before running an analysis.');
        return;
      }

      analysisAbortRef.current?.abort();
      const controller = new AbortController();
      analysisAbortRef.current = controller;

      setValidationMessage(null);
      setApiError(null);
      setIsAnalyzing(true);
      setSelectedCitation(null);

      try {
        const result = await analyzeIngredients(request, controller.signal);
        if (controller.signal.aborted) return;
        setApiState({ status: 'connected' });
        revealResults.current = !preserveExpansion;
        setAnalysis({ request, result });
        if (!preserveExpansion) {
          setSearchQuery('');
          setStatusFilter('all');
          const initialExpanded: Record<number, boolean> = {};
          const autoExpandFirstN = result.entries.length <= 4 ? result.entries.length : 1;
          let expandedCount = 0;
          for (const entry of result.entries) {
            if (entry.canonical_ingredient && expandedCount < autoExpandFirstN) {
              initialExpanded[entry.position] = true;
              expandedCount += 1;
            }
          }
          setExpandedPositions(initialExpanded);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof ApiClientError) {
          setApiError({ message: err.message, details: err.details });
        } else {
          setApiError({
            message:
              'The analysis service is unavailable. Your ingredients are still here. Try again in a moment.',
            details: [],
          });
        }
      } finally {
        if (analysisAbortRef.current === controller) {
          analysisAbortRef.current = null;
          setIsAnalyzing(false);
        }
      }
    },
    [],
  );

  const submitIngredients = (text: string) => {
    const concentrations = new Map<string, number>();
    for (const row of context.concentrations ?? []) {
      const name = row.name.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!name && !row.percent.trim()) continue;
      const percent = Number(row.percent);
      if (!name || !Number.isFinite(percent) || percent <= 0 || percent > 100) {
        setValidationMessage('Enter an ingredient name and a percentage greater than 0 and at most 100.');
        return;
      }
      if (concentrations.has(name)) {
        setValidationMessage('Enter one concentration per ingredient name.');
        return;
      }
      concentrations.set(name, percent);
    }
    void executeAnalysis({
      ingredients_text: text,
      product_context: {
        category: context.category,
        leave_on: context.exposureMode === 'leave_on',
        product_form: context.productForm,
        ...(concentrations.size > 0 && { known_concentrations: Object.fromEntries(concentrations) }),
      },
      confirmed_resolutions: {},
    });
  };

  const handleConfirmExternalInputAndSubmit = (confirmedText: string) => {
    setIngredientsText(confirmedText);
    submitIngredients(confirmedText);
  };

  const handleConfirmResolution = (normalizedText: string, targetIngredientId: string) => {
    if (!analysis) return;
    void executeAnalysis({
      ...analysis.request,
      confirmed_resolutions: {
        ...analysis.request.confirmed_resolutions,
        [normalizedText]: targetIngredientId,
      },
    }, true);
  };

  const openSavedReport = (request: AnalyzeRequest) => {
    setIngredientsText(request.ingredients_text);
    setContext({
      category: request.product_context.category,
      productForm: request.product_context.product_form,
      exposureMode: request.product_context.leave_on ? 'leave_on' : 'rinse_off',
      concentrations: Object.entries(request.product_context.known_concentrations ?? {})
        .map(([name, percent]) => ({ name, percent: String(percent) })),
    });
    window.location.hash = 'analyzer';
    void executeAnalysis(request);
  };

  const handleClear = () => {
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    setIsAnalyzing(false);
    setIngredientsText('');
    setContext((previous) => ({ ...previous, concentrations: [] }));
    setAnalysis(null);
    setSelectedCitation(null);
    setValidationMessage(null);
    setApiError(null);
    setSearchQuery('');
    setStatusFilter('all');
    setExpandedPositions({});
  };

  const filteredEntries = useMemo(() => {
    if (!analysisResult) return [];
    const q = searchQuery.trim().toLowerCase();

    return analysisResult.entries.filter((entry) => {
      if (statusFilter === 'recognized') {
        if (entry.match_status !== 'exact_match' && entry.match_status !== 'synonym_match') {
          return false;
        }
      } else if (statusFilter === 'ambiguous') {
        if (entry.match_status !== 'ambiguous') return false;
      } else if (statusFilter === 'unknown') {
        if (entry.match_status !== 'unknown') return false;
      }

      if (!q) return true;
      const inOriginal = entry.original_text.toLowerCase().includes(q);
      const inCanonical =
        entry.canonical_ingredient?.canonical_inci.toLowerCase().includes(q) ?? false;
      const inFunctions =
        entry.canonical_ingredient?.functions.some((f) =>
          f.replace(/_/g, ' ').toLowerCase().includes(q),
        ) ?? false;
      return inOriginal || inCanonical || inFunctions;
    });
  }, [analysisResult, searchQuery, statusFilter]);

  const resolvedPositions = useMemo(() => {
    if (!analysisResult) return [];
    return analysisResult.entries
      .filter((e) => e.canonical_ingredient !== null)
      .map((e) => e.position);
  }, [analysisResult]);

  const allExpanded =
    resolvedPositions.length > 0 && resolvedPositions.every((pos) => expandedPositions[pos]);

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedPositions({});
    } else {
      const next: Record<number, boolean> = {};
      for (const pos of resolvedPositions) {
        next[pos] = true;
      }
      setExpandedPositions(next);
    }
  };

  return (
    <div id="top" className="site-frame">
      <a className="skip-link" href="#analyzer">Skip to analyzer</a>
      <Header apiState={apiState} onRetryHealth={() => void checkBackendHealth()} />

      <main className="site-shell site-main">
        <EditorialHero />
        <IngredientInputPanel
          context={context}
          onContextChange={setContext}
          ingredientsText={ingredientsText}
          onIngredientsTextChange={(next) => {
            setIngredientsText(next);
            if (validationMessage) setValidationMessage(null);
          }}
          onSubmit={() => submitIngredients(ingredientsText)}
          onConfirmExternalInputAndSubmit={handleConfirmExternalInputAndSubmit}
          onClear={handleClear}
          isLoading={isAnalyzing}
          validationMessage={validationMessage}
        />
        <p role="status" className="sr-only">{isAnalyzing ? 'Analyzing the ingredient list…' : ''}</p>

        {apiError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-semibold">{apiError.message}</p>
                {apiError.details.length > 0 && (
                  <ul className="list-disc pl-4 text-amber-900">
                    {apiError.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {analysis && analysisResult && (
          <section ref={resultsRef} tabIndex={-1} aria-label="Analysis results"
            aria-busy={isAnalyzing} className="results-workspace space-y-4">
            <CoverageSummaryBanner
              coverage={analysisResult.coverage_summary}
              productContext={analysisResult.product_context}
              kbVersion={analysisResult.knowledge_base_version}
              globalLimitations={analysisResult.global_limitations}
            />

            {!isAnalyzing && <AdverseEffects key={`effects-${analysisResult.analysis_id}`}
              result={analysisResult} onOpenCitation={openCitation} />}

            {!isAnalyzing && (
              <PlainLanguageSummary
                key={analysisResult.analysis_id}
                request={analysis.request}
                result={analysisResult}
                onOpenCitation={openCitation}
              />
            )}

            {!isAnalyzing && (
              <RegulatoryStatus key={`regulatory-${analysisResult.analysis_id}`}
                request={analysis.request} knowledgeBaseVersion={analysisResult.knowledge_base_version} />
            )}

            <ResultsFilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              coverage={analysisResult.coverage_summary}
              allExpanded={allExpanded}
              onToggleExpandAll={handleToggleExpandAll}
            />

            {filteredEntries.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                No ingredients match your current filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredEntries.map((entry) => (
                  <IngredientCard
                    key={`${entry.position}-${entry.original_text}`}
                    entry={entry}
                    sources={analysisResult.sources}
                    expanded={Boolean(expandedPositions[entry.position])}
                    onToggleExpand={() =>
                      setExpandedPositions((prev) => ({
                        ...prev,
                        [entry.position]: !prev[entry.position],
                      }))
                    }
                    onOpenCitation={openCitation}
                    onConfirmResolution={handleConfirmResolution}
                    isReanalyzing={isAnalyzing}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        <ProductComparison current={analysis?.request} avoidance={avoidance} />
        <PersonalWorkspace analysis={analysis} onAvoidanceChange={setAvoidance}
          onOpenReport={openSavedReport} />
        <ScientificPrinciplesStrip />
      </main>

      <EvidenceDrawer
        selection={selectedCitation}
        opener={citationOpener.current}
        onClose={() => setSelectedCitation(null)}
      />
    </div>
  );
}
