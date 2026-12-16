import { useState } from 'react';
import { ImagePlus, Search } from 'lucide-react';
import catalogPhotos from '../data/product-photos.json';
import type { ProductContextDraft } from '../types/api';
import {
  findProducts, findProductsFromPhoto, findRelatedProducts, PRODUCT_CATALOG, PRODUCT_QUERY_LIMIT,
  type PublishedProduct,
} from '../utils/products';
import { ProductPhotoInput } from './ProductPhotoInput';
import { VoiceIngredientInput } from './VoiceIngredientInput';

const VISIBLE_RESULTS = 8;
const photos: Readonly<Record<string, { url: string; sourceUrl: string } | undefined>> = catalogPhotos;

type UseFormula = (ingredients: string, context: ProductContextDraft) => void;

function ProductOption({ product, onUseFormula }: { product: PublishedProduct; onUseFormula: UseFormula }) {
  const [imageFailed, setImageFailed] = useState(false);
  const photo = photos[product.id];
  return (
    <li className="flex min-w-0 flex-wrap items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
      {photo && !imageFailed && (
        <a href={photo.url} target="_blank" rel="noreferrer"
          className="shrink-0 rounded-lg border border-slate-200 bg-white p-1"
          aria-label={`View larger photo of ${product.name}`}>
          <img src={photo.url} alt={`${product.name} packaging`} width={88} height={104}
            className="h-[104px] w-[88px] object-contain" loading="lazy" decoding="async"
            referrerPolicy="no-referrer" onError={() => setImageFailed(true)} />
        </a>
      )}
      <div className="min-w-[10rem] flex-1">
        <h5 className="break-words text-sm font-semibold text-slate-900">{product.name}</h5>
        <p className="mt-1 text-xs text-slate-600">{[product.market, product.pack].filter(Boolean).join(' · ')}</p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs">
          <a className="text-brand-700 underline" href={product.source.url} target="_blank" rel="noreferrer">
            {product.source.label}
          </a>
          {product.brandPage && (
            <a className="text-brand-700 underline" href={product.brandPage} target="_blank" rel="noreferrer">
              Brand product page
            </a>
          )}
          {photo && !imageFailed && ![product.source.url, product.brandPage].includes(photo.sourceUrl) && (
            <a className="text-brand-700 underline" href={photo.sourceUrl} target="_blank" rel="noreferrer">
              Photo source
            </a>
          )}
        </div>
        <button type="button" className="editorial-primary mt-3"
          aria-label={`Review published ingredient list for ${product.name}`}
          onClick={() => onUseFormula(product.ingredients, product.context)}>
          Review published ingredient list
        </button>
      </div>
    </li>
  );
}

export function ProductLookup({ onUseFormula, onScanIngredients }: {
  onUseFormula: UseFormula;
  onScanIngredients: () => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublishedProduct[] | null>(null);
  const [showVoice, setShowVoice] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const [readFromPhoto, setReadFromPhoto] = useState(false);

  const search = (input: string, fromPhoto = false) => {
    const text = input.slice(0, PRODUCT_QUERY_LIMIT);
    const matches = fromPhoto ? findProductsFromPhoto(text) : findProducts(text);
    setQuery(text);
    setResults(matches);
    setReadFromPhoto(fromPhoto);
    setShowPhoto(matches.length === 0);
    setShowVoice(false);
  };

  const related = results?.length ? findRelatedProducts(results, 3) : [];

  return (
    <div className="space-y-4">
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        search(query, readFromPhoto);
      }}>
        <div>
          <label htmlFor="product-lookup-query" className="block text-sm font-semibold text-slate-900">
            Product name or front-label text
          </label>
          <p id="product-lookup-hint" className="mt-1 text-xs leading-relaxed text-slate-600">
            {readFromPhoto ? 'Text read from your photo. Edit it if the brand or variant looks wrong.'
              : `Search ${PRODUCT_CATALOG.length} published formulas. Include the brand, variant and SPF if shown.`}
          </p>
          <textarea
            id="product-lookup-query"
            className="ingredient-textarea mt-2"
            aria-describedby="product-lookup-hint"
            placeholder="Himalaya Sun Protect+ Ultra-Light Sunscreen Light Tint SPF 50 PA++++"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setResults(null);
              setReadFromPhoto(false);
              setShowPhoto(false);
            }}
            rows={3}
            maxLength={PRODUCT_QUERY_LIMIT}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="editorial-primary disabled:opacity-70" disabled={!query.trim()}>
            <Search size={16} aria-hidden="true" /> Find product
          </button>
          <button type="button" aria-expanded={showVoice} onClick={() => {
            setShowPhoto(false);
            setShowVoice(!showVoice);
          }}
            className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-800">
            {showVoice ? 'Hide product dictation' : 'Say the product name'}
          </button>
          <button type="button" aria-expanded={showPhoto} onClick={() => {
            setShowVoice(false);
            setShowPhoto(!showPhoto);
          }} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-800">
            <ImagePlus size={16} aria-hidden="true" /> {showPhoto ? 'Hide photo upload' : 'Use a product photo'}
          </button>
        </div>
      </form>
      {showVoice && (
        <VoiceIngredientInput mode="product" isAnalyzing={false}
          onSwitchToTextMode={() => {
            setShowVoice(false);
            document.getElementById('product-lookup-query')?.focus();
          }}
          onConfirmSpokenText={(text) => {
            search(text);
            document.getElementById('product-lookup-query')?.focus();
          }} />
      )}
      {results?.length === 0 && (
          <div role="status" className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-slate-800">
            <p>
              {readFromPhoto
                ? /\bingredients?\b/i.test(query)
                  ? 'This photo looks like an ingredient list rather than a front product name. Scan the ingredient panel directly to analyze every ingredient on your bottle.'
                  : 'The text on this photo didn’t match one of the 106 catalog products. You can edit the text above, retake a clearer front photo, or scan the ingredient panel on the back of your product.'
                : 'I couldn’t match that name to a catalog product. Share a photo of the front packaging, or scan the ingredient panel directly.'}
            </p>
            <button
              type="button"
              onClick={onScanIngredients}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Switch to Scan Label Photo
            </button>
          </div>
      )}
      {showPhoto && <ProductPhotoInput onRead={(text) => search(text, true)} onScanIngredients={onScanIngredients} />}
      {!!results?.length && (
          <section aria-labelledby="product-matches-heading">
            <h4 id="product-matches-heading" className="text-sm font-semibold text-slate-900">Possible matches</h4>
            <p className="mt-1 text-sm text-slate-700">
              Compare the packaging, market and variant with your product before selecting.
              {results.length > VISIBLE_RESULTS && ' Add the variant or SPF to narrow the results.'}
            </p>
            <ul className="mt-2 space-y-2">
              {results.slice(0, VISIBLE_RESULTS).map((product) => (
                <ProductOption key={product.id} product={product} onUseFormula={onUseFormula} />
              ))}
            </ul>
          </section>
      )}
      {related.length > 0 && (
        <section aria-labelledby="related-products-heading">
          <h4 id="related-products-heading" className="text-sm font-semibold text-slate-900">Related products</h4>
          <ul className="mt-2 space-y-2">
            {related.map((product) => <ProductOption key={product.id} product={product} onUseFormula={onUseFormula} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
