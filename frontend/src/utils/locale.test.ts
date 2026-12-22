import { describe, expect, it } from 'vitest';
import { negotiateLocale, parseAcceptLanguage, syncDocumentLanguage } from './locale';

describe('RFC 9110 locale negotiation and browser translation DOM sync', () => {
  it('orders Accept-Language ranges by q-weight, preserves order on ties, and drops q=0', () => {
    const parsed = parseAcceptLanguage('de;q=0.4, fr-CH;q=0.9, en-IN;q=0.9, es;q=0, *;q=0.1');
    expect(parsed.map((item) => `${item.tag}:${item.q}`)).toEqual([
      'fr-ch:0.9',
      'en-in:0.9',
      'de:0.4',
      '*:0.1',
    ]);
  });

  it('matches primary subtags cleanly and never uses naive substring matching', () => {
    expect(
      negotiateLocale({ acceptLanguage: 'fr;q=0.9, en-GB;q=0.8' }, ['de', 'en', 'pt'], 'en'),
    ).toBe('en');
    // 'french' is invalid BCP-47 / must never substring-match 'en'
    expect(
      negotiateLocale({ acceptLanguage: 'french;q=1.0, de-AT;q=0.7' }, ['en', 'de'], 'en'),
    ).toBe('de');
    // Explicit q=0 excludes a language even if listed first
    expect(
      negotiateLocale({ acceptLanguage: 'en;q=0, pt-BR;q=0.6' }, ['en', 'pt'], 'en'),
    ).toBe('pt');
  });

  it('prioritizes explicit URL and cookie locale overrides over Accept-Language', () => {
    expect(
      negotiateLocale(
        { urlLang: 'pt-PT', cookieLang: 'de', acceptLanguage: 'en-US,en;q=0.9' },
        ['en', 'de', 'pt'],
        'en',
      ),
    ).toBe('pt');
    expect(
      negotiateLocale(
        { urlLang: 'invalid_tag!', cookieLang: 'de-DE', acceptLanguage: 'en-US' },
        ['en', 'de'],
        'en',
      ),
    ).toBe('de');
  });

  it('synchronizes <html lang>, content-language meta tag, and document.title', () => {
    syncDocumentLanguage('en', "LabelLens — Know what's inside.");
    expect(document.documentElement.lang).toBe('en');
    expect(
      document.querySelector('meta[http-equiv="content-language"]')?.getAttribute('content'),
    ).toBe('en');
    expect(document.title).toBe("LabelLens — Know what's inside.");
  });
});
