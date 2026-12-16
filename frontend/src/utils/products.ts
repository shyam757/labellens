import type { ProductContextDraft } from '../types/api';

export interface PublishedProduct {
  id: string;
  name: string;
  brand: string;
  terms: string[];
  market: string;
  pack?: string;
  spf?: string;
  pa?: string;
  context: ProductContextDraft;
  ingredients: string;
  source: { label: string; url: string };
  brandPage?: string;
}

const STARTER_PRODUCTS: PublishedProduct[] = [
  {
    id: 'vaseline-gluta-hya-luminous-defense-in-175',
    brand: 'Vaseline',
    name: 'Vaseline Healthy Bright Gluta-Hya Luminous Defense Serum Burst Sunscreen SPF 50 PA+++',
    terms: ['vaseline', 'gluta hya', 'luminous defense', 'spf 50'],
    market: 'India', pack: '175 ml', spf: '50', pa: '+++',
    context: { category: 'sunscreen', exposureMode: 'leave_on', productForm: 'lotion' },
    ingredients: 'Water, Phenylbenzimidazole Sulfonic Acid, Cyclopentasiloxane, Ethylhexyl Methoxycinnamate, Triethanolamine, Disodium Phenyl Dibenzimidazole Tetrasulfonate, Tetrahydroxypropyl Ethylenediamine, Cyclopentasiloxane and Dimethicone Crosspolymer, Ammonium Acryloyldimethyltaurate/VP Copolymer, Glycerin, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Niacinamide, Cysteine, Glycine, Glutathione, Sodium PCA, Petrolatum, Xanthan Gum, Polysorbate 20, Sodium Hyaluronate Crosspolymer, Sodium Hyaluronate, Sodium Acetylated Hyaluronate, Hydrolyzed Sodium Hyaluronate, Pentylene Glycol, Ethylhexylglycerin, Disodium EDTA, Phenoxyethanol, 1,2-Hexanediol, Caprylyl Glycol, Sodium Hydroxide, Fragrance, Benzyl Alcohol, Hexyl Cinnamal, Linalool',
    source: {
      label: 'Tata 1mg ingredient listing',
      url: 'https://www.1mg.com/otc/vaseline-healthy-bright-gluta-hya-luminous-defence-serum-burst-sunscreen-spf-50-pa-otc1143195',
    },
    brandPage: 'https://www.vaseline.com/in/en/p/vaseline-gluta-hya-spf50-lightweight-sunscreen-lotion.html/08909106028340',
  },
  {
    id: 'neutrogena-ultra-sheer-dry-touch-in',
    brand: 'Neutrogena',
    name: 'Neutrogena Ultra Sheer Dry Touch Sunscreen SPF 50+',
    terms: ['neutrogena', 'ultra sheer', 'dry touch', 'spf 50'],
    market: 'India', spf: '50+',
    context: { category: 'sunscreen', exposureMode: 'leave_on', productForm: 'lotion' },
    ingredients: 'Water, Homosalate, Octocrylene, Butyl Methoxydibenzoylmethane, Ethylhexyl Salicylate, Methylene Bis-Benzotriazolyl Tetramethylbutylphenol, Ethylhexyl Triazone, Glycerin, Aluminum Starch Octenylsuccinate, Sodium Potassium Aluminum Silicate, Diisopropyl Adipate, Potassium Cetyl Phosphate, Phenoxyethanol, Triacontanyl PVP, Cetyl Alcohol, Glyceryl Stearate, Hydroxyacetophenone, Silica, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Tocopheryl Acetate, Hydrolyzed Jojoba Esters, PEG-75 Stearate, Titanium Dioxide (nano), Dimethicone, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Titanium Dioxide, Ceteth-20, Fragrance, Steareth-20, Acrylates/Dimethicone Copolymer, Disodium EDTA, Jojoba Esters, Sodium Hydroxide',
    source: { label: 'Neutrogena India ingredient listing', url: 'https://www.neutrogena.in/sun/ultra-sheer-sunscreen' },
  },
  {
    id: 'cerave-moisturising-cream-in',
    brand: 'CeraVe',
    name: 'CeraVe Moisturising Cream for Dry Skin',
    terms: ['cerave', 'moisturising cream'],
    market: 'India',
    context: { category: 'skincare', exposureMode: 'leave_on', productForm: 'cream' },
    ingredients: 'Aqua / Water / Eau, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Cetyl Alcohol, Ceteareth-20, Petrolatum, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Dimethicone, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Disodium EDTA, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin',
    source: { label: 'CeraVe India ingredient listing', url: 'https://www.ceraveindia.com/ceramides-skin-care/moisturisers/moisturising-cream' },
  },
];

const sourcedCatalogs = import.meta.glob<PublishedProduct[]>('../data/products-*.json', {
  eager: true, import: 'default',
});
export const PRODUCT_CATALOG = [...STARTER_PRODUCTS, ...Object.values(sourcedCatalogs).flat()];
export const PRODUCT_QUERY_LIMIT = 400;

const MARKET_NAMES: [RegExp, string][] = [
  [/\b(?:india|indian)\b/, 'India'],
  [/\b(?:us|usa|u s|united states|american)\b/, 'United States'],
  [/\b(?:south korea|korea|korean)\b/, 'South Korea'],
];
const GENERIC = new Set(['sunprotect', 'skin', 'sunscreen', 'sunblock', 'spf', 'pa', 'uv', 'light',
  'ultra', 'face', 'body', 'cream', 'lotion', 'gel', 'spray', 'stick', 'serum', 'foam', 'wash', 'cleanser',
  'protect', 'protection', 'definition', 'moisturizing', 'moisturising', 'for', 'the', 'a', 'with', 'and']);
const PA_GRADES: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };

function normalize(raw: string): string {
  return raw.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[’']s\b/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .replace(/\bs p f\b/g, 'spf')
    .replace(/\bp a\b/g, 'pa')
    .replace(/\bspf\s*fifty\b/g, 'spf 50')
    .replace(/\bspf(?=\d)/g, 'spf ')
    .replace(/\bgluta\s*hya(?:l)?\b/g, 'gluta hya')
    .replace(/\bdefence\b/g, 'defense')
    .replace(/\bmoisturizing\b/g, 'moisturising')
    .replace(/\bdot (?:and )?key\b/g, 'dot key')
    .replace(/\bre equil\b/g, 'reequil')
    .replace(/\b(?:dr|doctor) sheths?\b/g, 'dr sheth')
    .replace(/\bhula hoop by foxtale\b/g, 'hula hoop')
    .replace(/\bskin\s*1004\b/g, 'skin1004')
    .replace(/\bhimalaya[sn]\b/g, 'himalaya')
    .replace(/\bsun protect\b/g, 'sunprotect')
    .replace(/\bsun screen\b/g, 'sunscreen')
    .replace(/\bpa\s+(one|two|three|four|[1-4])\s*(?:plus\b|\++)/g,
      (_, grade: string) => `pa ${'+'.repeat(PA_GRADES[grade] ?? Number(grade))}`)
    .replace(/\bplus\b/g, '+')
    .replace(/\+\s+(?=\+)/g, '+')
    .trim();
}

const wordsOnly = (text: string) => text.replace(/\+/g, '').replace(/ +/g, ' ').trim();
const contains = (text: string, phrase: string) => ` ${text} `.includes(` ${phrase} `);
const distinctive = (word: string) => /^[a-z][a-z0-9]{2,}$/.test(word) && !GENERIC.has(word);

const index = PRODUCT_CATALOG.map((product) => {
  const brand = wordsOnly(normalize(product.brand));
  const title = wordsOnly(normalize(product.name));
  const terms = [...new Set(product.terms.map((term) => wordsOnly(normalize(term))))]
    .filter((term) => term && term !== brand);
  const brandTokens = new Set(brand.split(' '));
  const keywords = [...new Set(`${title} ${terms.join(' ')}`.split(' '))]
    .filter((word) => distinctive(word) && !brandTokens.has(word));
  return { product, brand, title, terms, keywords };
});

export function findProducts(rawQuery: string, allowBrandCandidates = false): PublishedProduct[] {
  let query = normalize(rawQuery.slice(0, PRODUCT_QUERY_LIMIT));
  if (/\bhimalaya\b/.test(query)) {
    query = query.replace(/\blight (?:take|tinted)\b/g, 'light tint');
  }
  if (/\b(?:malaysia|indonesia|thailand|philippines|singapore|uk|japan|australia|canada|europe)\b/.test(query)) return [];

  const market = MARKET_NAMES.find(([pattern]) => pattern.test(query))?.[1];
  const spf = query.match(/\bspf\s*(?:pa\s*\++\s+)?(\d{1,3})\b(?:\s*(\+)(?!\s*(?:pa\b|\+)))?/)?.slice(1).join('');
  const pa = query.match(/\bpa\s*(\++)/)?.[1];
  const pack = query.match(/\b(\d+)\s*(ml|g)\b/)?.slice(1).join(' ');
  const words = wordsOnly(query);
  const tint = /\b(?:tint|tinted)\b/.test(words) && !/\bnon tinted\b/.test(words);
  const untinted = /\b(?:untinted|non tinted)\b/.test(words);
  const shade = words.match(/\b(light|medium|deep|dark) tint(?:ed)?\b/)?.[1];
  const form = words.match(/(?<!\b(?:non|no|not|dont|doesnt|wont)\s)\b(spray|stick)\b/)?.[1];
  const category = /\b(?:sunscreen|sunblock|spf|cleanser|moisturising|face wash)\b/.test(words);
  return index.flatMap(({ product, brand, title, terms, keywords }) => {
    if (!contains(words, brand) || (!allowBrandCandidates && words === brand)
      || (market && product.market !== market)) return [];
    if (spf && spf.replace('+', '') !== product.spf?.replace('+', '')) return [];
    if (spf?.endsWith('+') && product.spf !== spf) return [];
    if (pa && product.pa !== pa) return [];
    if (pack && product.pack && pack !== product.pack) return [];
    const productTint = /\b(?:tint|tinted)\b/.test(title) && !/\bnon tinted\b/.test(title);
    if ((tint && !productTint) || (untinted && productTint)) return [];
    if (shade && !contains(title, `${shade} tint`) && !contains(title, `${shade} tinted`)) return [];
    if (form && product.context.productForm !== form) return [];

    const matchedTerms = terms.filter((term) => contains(words, term));
    const exact = matchedTerms.length === terms.length;
    const matchedWords = keywords.filter((word) => contains(words, word));
    const remainingWords = words.replace(brand, '').trim().split(' ');
    const broad = category && !remainingWords.some(distinctive);
    if (!exact && !broad && matchedWords.length < 2 && !allowBrandCandidates) return [];
    return [{ product, score: (exact ? 100 : 0) + matchedTerms.length * 4 + matchedWords.length * 2
      + (product.market === 'India' ? 1 : 0) }];
  }).sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
    .map(({ product }) => product);
}

const PHOTO_OCR_QUERY_LIMIT = 1200;
const PHOTO_BRAND_REPAIRS: [RegExp, string][] = [
  [/\b(?:dimalaya|h1malaya|hlmalaya)\b/g, 'himalaya'],
  [/\b(?:neutr0gena|neutrogen4)\b/g, 'neutrogena'],
  [/\b(?:vase1ine|vasellne)\b/g, 'vaseline'],
  [/\b(?:minima1ist|mlnimalist)\b/g, 'minimalist'],
  [/\b(?:aqua1ogica|aqual0gica)\b/g, 'aqualogica'],
  [/\b(?:cetaphi1|cetaphll)\b/g, 'cetaphil'],
  [/\b(?:b1oderma|bloderma)\b/g, 'bioderma'],
  [/\b(?:ceravc|cerav3)\b/g, 'cerave'],
];

export function findProductsFromPhoto(text: string): PublishedProduct[] {
  let front = normalize(text.slice(0, PHOTO_OCR_QUERY_LIMIT))
    .replace(/\bspf[il1]?(?=\s*\d)/g, 'spf ')
    .replace(/\bspf\s*([35])o\b/g, 'spf $10');

  const hasProductContext = /\b(?:sunscreen|sunblock|spf|lotion|cream|gel|serum|cleanser|moisturis\w*|ultra light)\b/.test(front);
  if (hasProductContext) {
    for (const [pattern, replacement] of PHOTO_BRAND_REPAIRS) {
      front = front.replace(pattern, replacement);
    }
  }

  const strict = findProducts(front);
  if (strict.length) return strict;
  const broad = findProducts(front, true);
  if (broad.length) return broad;

  // Curved or glossy front packaging frequently clips one '+' off 'PA++++', carries a
  // different retail pack size (e.g. 80 g vs 50 g), or notes 'Formulated in Korea/Europe'.
  // Keep explicit SPF mismatches strict, but relax PA count, pack size, and origin blurbs
  // so the user can visually compare candidate products before confirming.
  const relaxed = front
    .replace(/(?:\+\s*)?\bpa\s*\++/g, ' ')
    .replace(/\b\d+\s*(?:ml|g)\b/g, ' ')
    .replace(/\b(?:formulated|developed|designed|tested|inspired)\s+in\s+(?:south\s+korea|korea|japan|europe|france|uk|australia|canada)\b/g, ' ');
  const relaxedStrict = findProducts(relaxed);
  return relaxedStrict.length ? relaxedStrict : findProducts(relaxed, true);
}

export function findRelatedProducts(matches: PublishedProduct[], limit: number): PublishedProduct[] {
  const anchor = index.find(({ product }) => product.id === matches[0]?.id);
  if (!anchor) return [];
  const excluded = new Set(matches.map((product) => product.id));
  return index.flatMap(({ product, brand, keywords }) => {
    if (excluded.has(product.id) || product.context.category !== anchor.product.context.category
      || product.market !== anchor.product.market) return [];
    const sharedWords = keywords.filter((word) => anchor.keywords.includes(word)).length;
    const sameBrand = brand === anchor.brand;
    const sameForm = product.context.productForm === anchor.product.context.productForm;
    const sameSpf = anchor.product.spf !== undefined && product.spf === anchor.product.spf;
    if (!sameBrand && !sharedWords && !sameForm && !sameSpf) return [];
    return [{ product, score: (sameBrand ? 100 : 0) + sharedWords * 4 + Number(sameForm) + Number(sameSpf) }];
  }).sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name))
    .slice(0, limit).map(({ product }) => product);
}
