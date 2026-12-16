import { describe, expect, it } from 'vitest';
import { findProducts, findProductsFromPhoto, PRODUCT_CATALOG } from './products';

describe('published product lookup', () => {
  it('recovers the Himalaya Light Tint from the reported packaging OCR', () => {
    const front = 'dimalaya\nSINCE\n1930\nTECT+\nULTRA LIGHT\nSUNSCREEN\nLIGHT TINT\nSPFI\n50\nPA++++\n90%\nNATURAL\nORIGIN';
    expect(findProductsFromPhoto(front).map(({ id }) => id)).toEqual(['himalaya-sunprotect-light-tint-in']);
    expect(findProductsFromPhoto(front.replace('\n50\n', '\n30\n'))).toEqual([]);
    expect(findProductsFromPhoto('dimalaya 1930')).toEqual([]);
  });

  it('tolerates curved-tube PA clipping, retail pack differences, non-stick blurbs, and logo OCR typos in photos', () => {
    const vaselinePhoto = 'Vase1ine Healthy Bright Gluta-Hya Luminous Defense\nSPF 50 + PA++\nNon-stick light feel\n80 ml\nFormulated in Korea';
    expect(findProductsFromPhoto(vaselinePhoto)[0]?.id).toBe('vaseline-gluta-hya-luminous-defense-in-175');

    const himalayaClippedPa = 'H1malaya\nSUN PROTECT+\nULTRA-LIGHT SUNSCREEN\nLIGHT TINT\nSPF 5O PA+++';
    expect(findProductsFromPhoto(himalayaClippedPa).map(({ id }) => id)).toContain('himalaya-sunprotect-light-tint-in');
  });
  it('matches the dictated Himalaya Light Tint paragraph to its own label', () => {
    const candidates = findProducts('Himalayas sun protect ultra light sunscreen light take SPF PA plus plus plus plus 50 90% natural hygiene, jojoba and vitamin E makeup release wet resistant dermatologist for all skin types');
    expect(candidates.map((result) => result.id)).toEqual(['himalaya-sunprotect-light-tint-in']);
    expect(candidates[0].ingredients).toContain('CI 77492');
    expect(candidates[0].source.url).toMatch(/himalayawellness\.in.*AmazonPDP-02/);
  });

  it('does not substitute a sibling tint, shade, protection rating or country', () => {
    expect(findProducts('Himalaya Sunprotect Ultra Light Sunscreen SPF 50 PA+++ Light Tint')).toEqual([]);
    expect(findProducts('Himalaya Sunprotect Ultra Light Sunscreen SPF 50 Light Tint Malaysia')).toEqual([]);
    expect(findProducts('Himalaya Sunprotect ultra light dark tint SPF 50')).toEqual([]);
    expect(findProducts('Himalaya Ultra Light Sunscreen 100 ml Lotion')[0].id)
      .toBe('himalaya-sunprotect-lotion-in');
  });

  it('accepts spoken Himalaya brand and PA formatting while preserving conflicting ratings', () => {
    const name = 'Himalayan Sun Protect Ultra Light Sunscreen Light Tint SPF fifty PA';
    expect(findProducts(`${name} four plus`).map(({ id }) => id)).toEqual(['himalaya-sunprotect-light-tint-in']);
    expect(findProducts(`${name} three plus`)).toEqual([]);
  });
  it('finds the Indian Vaseline formula from the front of the pack', () => {
    const [product] = findProducts(
      "Vaseline's Healthy Bright Gluta-Hyal Luminous Defense SPF 50 PA+++ Serum Burst Sunscreen GlutaGlow Hyaluron 10X more powerful than vitamin C non-greasy alcohol free",
    );
    expect(product.market).toBe('India');
    expect(product.pack).toBe('175 ml');
    expect(product.ingredients).toContain('Polysorbate 20');
    expect(product.ingredients).toContain('1,2-Hexanediol');
    expect(product.source.label).toBe('Tata 1mg ingredient listing');
  });

  it('keeps other grades and variants out of the results', () => {
    expect(findProducts('Vaseline')).toEqual([]);
    expect(findProducts('Vaseline Gluta Hya Luminous Defense SPF 50 PA++++')).toEqual([]);
    expect(findProducts('Vaseline Gluta Hya Luminous Defense SPF 50 PA+++ 50 ml')).toEqual([]);
    expect(findProducts('Vaseline Gluta Hya Luminous Defense SPF 50 PA+++ Malaysia')).toEqual([]);
    expect(findProducts('CeraVe facial moisturising cream with SPF 50')).toEqual([]);
  });

  it('finds published formulas for other brands and label spellings', () => {
    expect(findProducts('CeraVe Moisturizing Cream')[0].ingredients).toContain('Ceramide NP');
    expect(findProducts('Neutrogena Ultra Sheer Dry Touch SPF50+')[0].ingredients).toContain('Octocrylene');
  });

  it('keeps a source and a unique id for each published sunscreen record', () => {
    const sunscreens = PRODUCT_CATALOG.filter((product) => product.context.category === 'sunscreen');
    expect(sunscreens.length).toBeGreaterThanOrEqual(100);
    expect(new Set(PRODUCT_CATALOG.map((product) => product.id)).size).toBe(PRODUCT_CATALOG.length);
    for (const { name, source, ingredients } of PRODUCT_CATALOG) {
      expect(source.url, name).toMatch(/^https:\/\//);
      expect(ingredients.split(',').length, name).toBeGreaterThan(5);
    }
  });

  it('finds each catalog product by its published name and market', () => {
    const missing = PRODUCT_CATALOG.filter((product) => {
      let name = product.name;
      if (!product.spf) name = name.replace(/\bSPF\s*\d+\+?/i, '');
      if (!product.pa) name = name.replace(/\bPA\s*\++/i, '');
      return !findProducts(`${name} ${product.market}`).some((match) => match.id === product.id);
    });
    expect(missing.map(({ id }) => id)).toEqual([]);
  });
});
