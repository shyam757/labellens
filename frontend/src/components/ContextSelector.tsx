import type { ExposureMode, ProductCategory, ProductContextDraft, ProductForm } from '../types/api';

interface ContextSelectorProps {
  value: ProductContextDraft;
  onChange: (next: ProductContextDraft) => void;
}

const CATEGORIES: Array<{ id: ProductCategory; label: string; helper: string }> = [
  {
    id: 'sunscreen',
    label: 'Sunscreen',
    helper: 'UV filters and exposure route',
  },
  {
    id: 'skincare',
    label: 'Skincare & Cosmetics',
    helper: 'Creams, serums, cleansers, and more',
  },
];

const PRODUCT_FORMS: Array<{ id: ProductForm; label: string }> = [
  { id: 'cream', label: 'Cream' },
  { id: 'lotion', label: 'Lotion / Fluid' },
  { id: 'gel', label: 'Gel' },
  { id: 'serum', label: 'Serum' },
  { id: 'cleanser', label: 'Cleanser / Wash' },
  { id: 'spray', label: 'Spray / Mist' },
  { id: 'stick', label: 'Stick' },
  { id: 'powder', label: 'Loose / Pressed Powder' },
];

export function ContextSelector({ value, onChange }: ContextSelectorProps) {
  const concentrations = value.concentrations ?? [];
  const airborne = value.productForm === 'spray' || value.productForm === 'powder';
  const handleCategoryChange = (category: ProductCategory) => {
    onChange({ ...value, category });
  };

  const handleExposureChange = (exposureMode: ExposureMode) => {
    onChange({ ...value, exposureMode });
  };

  return (
    <div className="context-card space-y-4">
      <div>
        <h3 className="workspace-label">Product context</h3>

        <div className="context-category-grid" role="group" aria-label="Product category">
          {CATEGORIES.map((cat) => {
            const selected = value.category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={selected}
                onClick={() => handleCategoryChange(cat.id)}
                className={`rounded-xl border p-3.5 text-left transition ${
                  selected
                    ? 'border-brand-600 bg-brand-50/70 ring-1 ring-brand-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">{cat.label}</span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      selected ? 'bg-brand-600' : 'bg-slate-200'
                    }`}
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-1 text-xs text-slate-600">{cat.helper}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="context-settings-grid">
        <div>
          <p id="contact-mode-label" className="block text-xs font-medium text-slate-700">
            Application
          </p>
          <div role="group" aria-labelledby="contact-mode-label" className="mt-1.5 inline-flex w-full rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              aria-pressed={value.exposureMode === 'leave_on'}
              onClick={() => handleExposureChange('leave_on')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                value.exposureMode === 'leave_on'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Leave-on
            </button>
            <button
              type="button"
              aria-pressed={value.exposureMode === 'rinse_off'}
              onClick={() => handleExposureChange('rinse_off')}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                value.exposureMode === 'rinse_off'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rinse-off
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="product-form" className="block text-xs font-medium text-slate-700">
            Product form
          </label>
          <select
            id="product-form"
            aria-describedby={airborne ? 'airborne-context' : undefined}
            value={value.productForm}
            onChange={(e) =>
              onChange({ ...value, productForm: e.target.value as ProductForm })
            }
            className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 shadow-sm focus:border-brand-600"
          >
            {PRODUCT_FORMS.map((form) => (
              <option key={form.id} value={form.id}>
                {form.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {airborne && (
        <p id="airborne-context" className="text-xs text-slate-600">
          Findings on breathing in airborne particles appear separately from findings on skin use.
        </p>
      )}
      <details className="rounded-lg border border-slate-200 bg-white p-3">
        <summary className="cursor-pointer text-xs font-medium text-slate-800">
          Known concentrations (optional){concentrations.length > 0 ? ` · ${concentrations.length}` : ''}
        </summary>
        <div className="mt-2 space-y-2">
          <p className="text-xs text-slate-600">Enter percentages by weight when the label gives them.</p>
          {concentrations.map((row, index) => (
            <div key={index} className="concentration-row grid grid-cols-[minmax(0,1fr)_5rem_auto] items-end gap-2">
              <label className="concentration-ingredient text-xs text-slate-700">
                Ingredient
                <input
                  className="mt-1 w-full rounded-md border border-slate-300 p-1.5"
                  aria-label={`Concentration ingredient ${index + 1}`}
                  maxLength={200}
                  value={row.name}
                  onChange={(event) => onChange({
                    ...value, concentrations: concentrations.map((item, i) =>
                      i === index ? { ...item, name: event.target.value } : item),
                  })}
                />
              </label>
              <label className="text-xs text-slate-700">
                % w/w
                <input
                  className="mt-1 w-full rounded-md border border-slate-300 p-1.5"
                  aria-label={`Concentration percentage ${index + 1}`}
                  type="number" inputMode="decimal" min="0" max="100" step="any"
                  value={row.percent}
                  onChange={(event) => onChange({
                    ...value, concentrations: concentrations.map((item, i) =>
                      i === index ? { ...item, percent: event.target.value } : item),
                  })}
                />
              </label>
              <button
                type="button" className="min-h-8 text-xs text-brand-800 underline"
                aria-label={`Remove concentration ${index + 1}`}
                onClick={() => onChange({
                  ...value, concentrations: concentrations.filter((_, i) => i !== index),
                })}
              >Remove</button>
            </div>
          ))}
          <button
            type="button" className="text-xs font-semibold text-brand-800 underline"
            disabled={concentrations.length >= 200}
            onClick={() => onChange({
              ...value, concentrations: [...concentrations, { name: '', percent: '' }],
            })}
          >Add concentration</button>
        </div>
      </details>
    </div>
  );
}
