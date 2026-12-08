import { useState, type KeyboardEvent } from 'react';
import { ArrowRight, Camera, Keyboard, Loader2, Mic, Search, X } from 'lucide-react';
import type { InputMode, ProductContextDraft } from '../types/api';
import { ContextSelector } from './ContextSelector';
import { PhotoLabelScanner } from './PhotoLabelScanner';
import { ProductLookup } from './ProductLookup';
import { VoiceIngredientInput } from './VoiceIngredientInput';

const MAX_CHARACTERS = 10000;

export const ILLUSTRATIVE_SAMPLES: Array<{
  label: string;
  context: ProductContextDraft;
  ingredients: string;
}> = [
  {
    label: 'Mineral sunscreen cream',
    context: { category: 'sunscreen', exposureMode: 'leave_on', productForm: 'cream' },
    ingredients:
      'Aqua/Water/Eau, Zinc Oxide (nano), CI 77891 (Titanium Dioxide), Glycerin, Dimethicone, Polysorbate 80, Tocopherol, Phenoxyethanol, ExampleBotanicalExtract',
  },
  {
    label: 'Mineral sunscreen spray',
    context: { category: 'sunscreen', exposureMode: 'leave_on', productForm: 'spray' },
    ingredients:
      'Aqua, Zinc Oxide, Titanium Dioxide, Glycerin, Polysorbate 80, Phenoxyethanol',
  },
  {
    label: 'Hydrating serum',
    context: { category: 'skincare', exposureMode: 'leave_on', productForm: 'serum' },
    ingredients:
      'Water (Aqua), Glycerin, Niacinamide, Hyaluronic Acid, Vitamin E, Phenoxyethanol',
  },
];

interface IngredientInputPanelProps {
  context: ProductContextDraft;
  onContextChange: (next: ProductContextDraft) => void;
  ingredientsText: string;
  onIngredientsTextChange: (next: string) => void;
  onSubmit: () => void;
  onConfirmExternalInputAndSubmit: (confirmedText: string) => void;
  onClear: () => void;
  isLoading: boolean;
  validationMessage: string | null;
}

const INPUT_MODES: Array<{
  id: InputMode;
  label: string;
  sublabel: string;
  icon: typeof Keyboard;
}> = [
  {
    id: 'text',
    label: 'Type or Paste',
    sublabel: 'Enter a list',
    icon: Keyboard,
  },
  {
    id: 'photo',
    label: 'Scan Label Photo',
    sublabel: 'Camera or upload',
    icon: Camera,
  },
  {
    id: 'voice',
    label: 'Voice Dictation',
    sublabel: 'Speak your list',
    icon: Mic,
  },
  {
    id: 'product',
    label: 'Find Product',
    sublabel: 'Search by name',
    icon: Search,
  },
];

export function IngredientInputPanel({
  context,
  onContextChange,
  ingredientsText,
  onIngredientsTextChange,
  onSubmit,
  onConfirmExternalInputAndSubmit,
  onClear,
  isLoading,
  validationMessage,
}: IngredientInputPanelProps) {
  const [inputMode, setInputMode] = useState<InputMode>('text');

  const handleLoadSample = (sample: (typeof ILLUSTRATIVE_SAMPLES)[number]) => {
    setInputMode('text');
    onContextChange(sample.context);
    onIngredientsTextChange(sample.ingredients);
  };

  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit();
  };

  const handleTabKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = INPUT_MODES.findIndex((mode) => mode.id === inputMode);
    const last = INPUT_MODES.length - 1;
    const destinations: Record<string, number> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    };
    const next = destinations[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setInputMode(INPUT_MODES[next].id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <section
      id="analyzer"
      tabIndex={-1}
      aria-labelledby="analyzer-heading"
      className="analyzer-workspace"
    >
      <div className="analyzer-heading">
        <h2 id="analyzer-heading" className="editorial-section-title">Ingredient analyzer</h2>
        <p>Use the ingredient list on the packaging or look up a product by name.</p>
      </div>

      <div className="analyzer-grid">
        <ContextSelector value={context} onChange={onContextChange} />

        <div className="analyzer-input">
          <h3 className="workspace-label">Ingredient list</h3>
          <div
            role="tablist"
            aria-label="Ingredient input method"
            onKeyDown={handleTabKeys}
            className="input-tabs"
          >
            {INPUT_MODES.map((mode) => {
              const Icon = mode.icon;
              const active = inputMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="tab"
                  id={'mode-' + mode.id}
                  aria-controls="input-mode-panel"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setInputMode(mode.id)}
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-brand-600 bg-brand-50/70 ring-1 ring-brand-600'
                      : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active ? 'bg-brand-600 text-white' : 'bg-brand-100 text-brand-700'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{mode.label}</p>
                    <p className="input-tab-hint text-xs text-slate-600">{mode.sublabel}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div id="input-mode-panel" role="tabpanel" aria-labelledby={'mode-' + inputMode}>
            {inputMode === 'text' && (
              <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="ingredients-input" className="sr-only">
                    Paste ingredient list (INCI)
                  </label>
                  <textarea
                    id="ingredients-input"
                    rows={5}
                    maxLength={MAX_CHARACTERS}
                    value={ingredientsText}
                    onChange={(e) => onIngredientsTextChange(e.target.value)}
                    placeholder="Paste ingredients here, separated by commas or new lines."
                    aria-invalid={validationMessage ? true : undefined}
                    aria-describedby={validationMessage ? 'ingredients-validation' : undefined}
                    className="ingredient-textarea"
                  />

                  {validationMessage && (
                    <p id="ingredients-validation" role="alert" className="mt-2 text-xs font-medium text-amber-800">
                      {validationMessage}
                    </p>
                  )}
                </div>

                <div className="sample-row">
                  <span>Try an example</span>
                  {ILLUSTRATIVE_SAMPLES.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => handleLoadSample(sample)}
                      className="sample-chip"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-slate-500">
                    {ingredientsText.length.toLocaleString()} / {MAX_CHARACTERS.toLocaleString()} characters
                  </p>
                  <div className="analysis-actions flex items-center gap-2.5">
                    {ingredientsText.length > 0 && (
                      <button
                        type="button"
                        onClick={onClear}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        Clear
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="editorial-primary disabled:opacity-70"
                    >
                      <span>{isLoading ? 'Analyzing…' : 'Analyze Ingredients'}</span>
                      {isLoading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                        : <ArrowRight size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {inputMode === 'photo' && (
              <PhotoLabelScanner
                isAnalyzing={isLoading}
                onConfirmExtractedText={(confirmedText) => {
                  setInputMode('text');
                  onConfirmExternalInputAndSubmit(confirmedText);
                }}
              />
            )}

            {inputMode === 'voice' && (
              <VoiceIngredientInput
                isAnalyzing={isLoading}
                onSwitchToTextMode={() => setInputMode('text')}
                onConfirmSpokenText={(confirmedText) => {
                  setInputMode('text');
                  onConfirmExternalInputAndSubmit(confirmedText);
                }}
              />
            )}

            {inputMode === 'product' && (
              <ProductLookup onScanIngredients={() => {
                setInputMode('photo');
                requestAnimationFrame(() => document.getElementById('mode-photo')?.focus());
              }} onUseFormula={(ingredients, productContext) => {
                onContextChange(productContext);
                onIngredientsTextChange(ingredients);
                setInputMode('text');
                requestAnimationFrame(() => document.getElementById('ingredients-input')?.focus());
              }} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
