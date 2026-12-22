export const SUPPORTED_LOCALES = ['en'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = 'en';

interface LanguageRange {
  tag: string;
  primary: string;
  q: number;
  index: number;
}

/**
 * Parse an RFC 9110 `Accept-Language` header (with `q=` weights and primary subtags)
 * without naive substring matching (e.g. `"french"` never matches `"en"`).
 */
export function parseAcceptLanguage(header: string | null | undefined): LanguageRange[] {
  if (!header || !header.trim()) return [];
  const ranges: LanguageRange[] = [];

  header.split(',').forEach((rawPart, index) => {
    const segments = rawPart.trim().split(';').map((s) => s.trim()).filter(Boolean);
    if (segments.length === 0) return;

    const tag = segments[0].toLowerCase();
    if (tag !== '*' && !/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/.test(tag)) return;

    let q = 1.0;
    for (const param of segments.slice(1)) {
      const match = /^q\s*=\s*(0(?:\.\d{1,3})?|1(?:\.0{1,3})?)$/i.exec(param);
      if (!match) continue;
      q = Number(match[1]);
    }
    if (!Number.isFinite(q) || q <= 0 || q > 1) return;

    const primary = tag.split('-')[0];
    ranges.push({ tag, primary, q, index });
  });

  return ranges.sort((a, b) => b.q - a.q || a.index - b.index);
}

/**
 * Negotiate the best supported locale from URL `?lang=`, `Accept-Language` weights, or fallback.
 */
export function negotiateLocale(
  options: {
    urlLang?: string | null;
    cookieLang?: string | null;
    acceptLanguage?: string | null;
  },
  supported: readonly string[] = SUPPORTED_LOCALES,
  fallback = DEFAULT_LOCALE,
): string {
  const normalizedSupported = new Map<string, string>();
  const primarySupported = new Map<string, string>();
  for (const loc of supported) {
    const lower = loc.toLowerCase();
    normalizedSupported.set(lower, loc);
    const primary = lower.split('-')[0];
    if (!primarySupported.has(primary)) primarySupported.set(primary, loc);
  }

  const resolveSingle = (candidate: string | null | undefined): string | null => {
    if (!candidate) return null;
    const clean = candidate.trim().toLowerCase();
    if (!/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/.test(clean)) return null;
    return normalizedSupported.get(clean) ?? primarySupported.get(clean.split('-')[0]) ?? null;
  };

  const explicit = resolveSingle(options.urlLang) ?? resolveSingle(options.cookieLang);
  if (explicit) return explicit;

  for (const range of parseAcceptLanguage(options.acceptLanguage)) {
    if (range.tag === '*') return fallback;
    const matched = normalizedSupported.get(range.tag) ?? primarySupported.get(range.primary);
    if (matched) return matched;
  }

  return fallback;
}

/**
 * Synchronize `<html lang>`, `<meta http-equiv="content-language">`, and `document.title`
 * so Chrome / Safari translation tools accurately detect the active page language.
 */
export function syncDocumentLanguage(locale: string, title?: string): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale;

  let meta = document.querySelector<HTMLMetaElement>('meta[http-equiv="content-language"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('http-equiv', 'content-language');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', locale);

  if (title) {
    document.title = title;
  }
}
