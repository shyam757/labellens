import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import type { AnalyzeResponse, HealthResponse, OcrExtractResponse } from './types/api';
import * as speech from './utils/speech';

const MOCK_HEALTH: HealthResponse = {
  status: 'ok',
  service: 'labellens-api',
  version: '0.2.0',
  environment: 'test',
  knowledge_base_version: '0.2.0',
  reviewed_ingredient_count: 10,
};

const MOCK_ANALYSIS_INITIAL: AnalyzeResponse = {
  analysis_id: '11111111-1111-4111-8111-111111111111',
  knowledge_base_version: '0.2.0',
  reviewed_ingredient_count: 10,
  product_context: {
    category: 'skincare',
    leave_on: true,
    product_form: 'serum',
  },
  coverage_summary: {
    total_entries: 3,
    unique_entries: 3,
    recognized_entries: 1,
    exact_matches: 1,
    synonym_matches: 0,
    ambiguous_matches: 1,
    unknown_entries: 1,
    duplicates_detected: 0,
  },
  global_limitations: ['Ingredient lists alone do not disclose exact concentrations.'],
  entries: [
    {
      position: 1,
      original_text: 'Glycerin',
      normalized_text: 'glycerin',
      detected_nano_qualifier: false,
      is_duplicate: false,
      first_occurrence_position: null,
      match_status: 'exact_match',
      matched_via: 'Canonical INCI name',
      user_confirmed: false,
      canonical_ingredient: {
        id: 'ing_glycerin',
        canonical_inci: 'Glycerin',
        synonyms: ['Glycerol'],
        identifiers: {
          cas_number: '56-81-5',
          ec_number: '200-289-5',
          pubchem_cid: '753',
          cosing_note: 'Humectant',
        },
        functions: ['humectant'],
        plain_summary: 'A trihydric alcohol humectant that attracts water.',
        version: '1.0.0',
      },
      ambiguous_candidates: [],
      clarification_note: null,
      claims: [
        {
          id: 'clm_glycerin_exposure_01',
          source_id: 'src_cir_glycerin_2019',
          claim_category: 'exposure_risk_context',
          statement: 'Glycerin is safe as used in cosmetics across leave-on and rinse-off ranges.',
          supporting_passage: 'CIR 2019 Safety Assessment concluding safety across cosmetic uses.',
          exposure_route: 'topical',
          exposure_context: 'Leave-on and rinse-off cosmetics',
          evidence_strength: 'strong',
          evidence_rationale: 'Comprehensive CIR Expert Panel review.',
          limitations: 'Exact percentage in finished formula is unknown.',
          applies_directly_to_context: true,
        },
      ],
      uncertainty_notes: ['Exact concentration of Glycerin in this product is not disclosed.'],
    },
    {
      position: 2,
      original_text: 'Vitamin E',
      normalized_text: 'vitamin e',
      detected_nano_qualifier: false,
      is_duplicate: false,
      first_occurrence_position: null,
      match_status: 'ambiguous',
      matched_via: null,
      user_confirmed: false,
      canonical_ingredient: null,
      ambiguous_candidates: [
        {
          ingredient_id: 'ing_tocopherol',
          canonical_inci: 'Tocopherol',
          reason: "Curated INCI candidate for 'Vitamin E'",
        },
      ],
      clarification_note:
        "Informal lists write 'Vitamin E' for either pure Tocopherol or Tocopheryl Acetate.",
      claims: [],
      uncertainty_notes: ['Ambiguous ingredient name — please confirm.'],
    },
    {
      position: 3,
      original_text: 'ExampleUnknown',
      normalized_text: 'exampleunknown',
      detected_nano_qualifier: false,
      is_duplicate: false,
      first_occurrence_position: null,
      match_status: 'unknown',
      matched_via: null,
      user_confirmed: false,
      canonical_ingredient: null,
      ambiguous_candidates: [],
      clarification_note: null,
      claims: [],
      uncertainty_notes: ['Not yet present in LabelLens reviewed knowledge base.'],
    },
  ],
  sources: {
    src_cir_glycerin_2019: {
      id: 'src_cir_glycerin_2019',
      title: 'Safety Assessment of Glycerin as Used in Cosmetics',
      authors_or_org: 'Cosmetic Ingredient Review (CIR) Expert Panel',
      source_type: 'safety_assessment',
      url_or_doi: 'https://doi.org/10.1177/1091581819883820',
      published_date: '2019',
      accessed_date: '2026-12-05',
      license_or_usage_rights: 'DOI citation with original summary only',
    },
  },
};

const MOCK_OCR_RESPONSE: OcrExtractResponse = {
  detected_format: 'png',
  image_width: 800,
  image_height: 300,
  raw_transcription: 'SUNSCREEN LOTION\nIngredients: Glycerin, Vitamin E, Phenoxyethano1',
  extracted_ingredients_text: 'Glycerin, Vitamin E, Phenoxyethano1',
  mean_confidence: 0.86,
  low_confidence_count: 1,
  lines: [
    { text: 'SUNSCREEN LOTION', confidence: 0.98 },
    { text: 'Ingredients: Glycerin, Vitamin E, Phenoxyethano1', confidence: 0.74 },
  ],
  tokens: [
    { original_text: 'Glycerin', confidence: 0.94, low_confidence: false },
    { original_text: 'Vitamin E', confidence: 0.91, low_confidence: false },
    { original_text: 'Phenoxyethano1', confidence: 0.68, low_confidence: true, suggestion: 'Phenoxyethanol' },
  ],
  requires_user_confirmation: true,
  privacy_note: 'Processed ephemerally in memory with EXIF stripped; image was not saved to disk.',
};

const MOCK_EXPLANATION = {
  mode: 'curated',
  message: 'From the reviewed ingredient records.',
  bullets: [{
    claim_id: 'clm_glycerin_exposure_01',
    text: 'The review covers leave-on and rinse-off uses of glycerin.',
    source_ids: ['src_cir_glycerin_2019'],
    exposure_context: 'Leave-on and rinse-off cosmetics',
    limitations: 'The concentration in this formula is unknown.',
  }],
};

describe('LabelLens Multi-Modal End-to-End UI', () => {
  it('compares resolved synonyms as a guest and shows unresolved entries separately', async () => {
    const ingredient = MOCK_ANALYSIS_INITIAL.entries[0];
    const other: AnalyzeResponse = {
      ...MOCK_ANALYSIS_INITIAL,
      entries: [
        { ...ingredient, original_text: 'Glycerol', match_status: 'synonym_match' },
        { ...ingredient, position: 2, original_text: 'Aqua', claims: [],
          canonical_ingredient: { ...ingredient.canonical_ingredient!, id: 'ing_aqua', canonical_inci: 'Aqua', functions: ['solvent'] } },
      ],
    };
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(MOCK_HEALTH))
      .mockResolvedValueOnce(Response.json(MOCK_ANALYSIS_INITIAL))
      .mockResolvedValueOnce(Response.json(other));
    const user = userEvent.setup();
    render(<App />);
    const comparison = screen.getByRole('region', { name: 'Compare two products' });
    await user.type(within(comparison).getByLabelText('Product A ingredients'), 'Glycerin, Vitamin E, ExampleUnknown');
    await user.type(within(comparison).getByLabelText('Product B ingredients'), 'Glycerol, Aqua');
    await user.click(within(comparison).getByRole('button', { name: 'Compare products' }));
    const shared = (await within(comparison).findByRole('heading', { name: 'Shared reviewed ingredients' })).parentElement!;
    expect(within(shared).getByText('Glycerin')).toBeVisible();
    expect(within(shared).getByText('Humectant')).toBeVisible();
    expect(within(shared).queryByText('Aqua')).toBeNull();
    expect(within(comparison).getByText(/Vitamin E, ExampleUnknown/, { selector: 'p' })).toBeVisible();
    expect(within(comparison).getByText(/1 of 2 reviewed matches/)).toBeVisible();
    expect(fetchSpy.mock.calls.slice(1).map(([url]) => String(url).split('/').pop())).toEqual(['analyze', 'analyze']);
  });

  it('preserves sun-stick product form in comparison and aborts in-flight analysis on Clear', async () => {
    let resolvePending!: (response: Response) => void;
    const pendingResponse = new Promise<Response>((resolve) => {
      resolvePending = resolve;
    });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(MOCK_HEALTH))
      .mockResolvedValueOnce(Response.json({
        ...MOCK_ANALYSIS_INITIAL,
        product_context: { category: 'sunscreen', leave_on: true, product_form: 'stick' },
      }))
      .mockReturnValueOnce(pendingResponse);

    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByLabelText('Product form'), 'stick');
    await user.type(screen.getByLabelText(/paste ingredient list/i), 'Glycerin');
    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));
    await screen.findByRole('region', { name: 'Analysis results' });

    const comparison = screen.getByRole('region', { name: 'Compare two products' });
    await user.click(within(comparison).getByRole('button', { name: 'Use latest analysis for Product A' }));
    const productA = within(comparison).getByRole('group', { name: 'Product A' });
    expect(within(productA).getByLabelText('Form')).toHaveValue('stick');

    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));
    await user.click(screen.getByRole('button', { name: /^clear$/i }));
    await act(async () => {
      resolvePending(Response.json(MOCK_ANALYSIS_INITIAL));
    });
    expect(screen.queryByRole('region', { name: 'Analysis results' })).toBeNull();
  });

  it('submits the selected product context and explains a form mismatch in the ingredient card', async () => {
    const entry = MOCK_ANALYSIS_INITIAL.entries[0];
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(MOCK_HEALTH))
      .mockResolvedValueOnce(Response.json({
        ...MOCK_ANALYSIS_INITIAL,
        entries: [{
          ...entry,
          claims: [{
            ...entry.claims[0], context_status: 'different_form', applies_directly_to_context: false,
          }],
        }],
      }));
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByLabelText('Product form'), 'spray');
    expect(screen.getByText(/findings on breathing in airborne particles/i)).toBeVisible();
    await user.click(screen.getByText(/known concentrations/i));
    await user.click(screen.getByRole('button', { name: 'Add concentration' }));
    await user.type(screen.getByLabelText('Concentration ingredient 1'), 'Glycerin');
    await user.type(screen.getByLabelText('Concentration percentage 1'), '2.5');
    await user.type(screen.getByLabelText(/paste ingredient list/i), 'Glycerin');
    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));
    expect(await screen.findByText('Different product form')).toBeVisible();
    const payload = JSON.parse(String(fetchSpy.mock.lastCall?.[1]?.body));
    expect(payload.product_context).toMatchObject({
      product_form: 'spray', known_concentrations: { glycerin: 2.5 },
    });
  });

  it('explains the submitted snapshot on demand and opens the reviewed citation', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(MOCK_HEALTH))
      .mockResolvedValueOnce(Response.json(MOCK_ANALYSIS_INITIAL))
      .mockResolvedValueOnce(Response.json(MOCK_EXPLANATION))
      .mockResolvedValueOnce(Response.json(MOCK_EXPLANATION))
      .mockResolvedValueOnce(Response.json({ ...MOCK_EXPLANATION, mode: 'ai' }));
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByLabelText(/paste ingredient list/i);
    await user.type(input, 'Glycerin, Vitamin E, ExampleUnknown');
    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));
    const toggle = await screen.findByRole('button', { name: /show summary/i });
    await user.clear(input);
    await user.type(input, 'Changed draft');
    expect(fetchSpy.mock.calls).toHaveLength(2);
    await user.click(toggle);

    const panel = screen.getByRole('region', { name: /plain-language summary/i });
    expect(await within(panel).findByText(MOCK_EXPLANATION.bullets[0].text)).toBeVisible();
    expect(within(panel).getByText(/curated summary/i)).toBeVisible();
    expect(within(panel).getByText(MOCK_EXPLANATION.bullets[0].exposure_context)).toBeVisible();
    expect(within(panel).getByText(MOCK_EXPLANATION.bullets[0].limitations)).toBeVisible();
    const request = JSON.parse(String(fetchSpy.mock.calls[2][1]?.body));
    expect(fetchSpy.mock.calls[2][0]).toMatch(/\/api\/explain$/);
    expect(request).toEqual({
      analysis: {
        ingredients_text: 'Glycerin, Vitamin E, ExampleUnknown',
        product_context: { category: 'sunscreen', leave_on: true, product_form: 'cream' },
        confirmed_resolutions: {},
      },
      knowledge_base_version: MOCK_ANALYSIS_INITIAL.knowledge_base_version,
    });
    await user.click(within(panel).getByRole('button', { name: /CIR Panel \(2019\)/i }));
    expect(within(screen.getByRole('dialog')).getByText(
      MOCK_ANALYSIS_INITIAL.sources.src_cir_glycerin_2019.title,
    )).toBeVisible();
    await user.keyboard('{Escape}');
    const focus = within(panel).getByRole('combobox', { name: /ingredient/i });
    expect(within(focus).getAllByRole('option')).toHaveLength(2);
    await user.selectOptions(focus, 'ing_glycerin');
    await user.click(within(panel).getByRole('button', { name: 'What does it do?' }));
    expect(JSON.parse(String(fetchSpy.mock.lastCall?.[1]?.body))).toEqual({
      ...request, ingredient_id: 'ing_glycerin', question: 'What does it do?',
    });
    expect(await within(panel).findByText(/AI-assisted summary/i)).toBeVisible();
  });

  it('keeps cards available during a summary error and discards a late retry after reanalysis', async () => {
    let finishRetry!: (response: Response) => void;
    const retry = new Promise<Response>((resolve) => { finishRetry = resolve; });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(MOCK_HEALTH))
      .mockResolvedValueOnce(Response.json(MOCK_ANALYSIS_INITIAL))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockReturnValueOnce(retry)
      .mockResolvedValueOnce(Response.json({ ...MOCK_ANALYSIS_INITIAL, analysis_id: 'second' }));
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/paste ingredient list/i), 'Glycerin');
    const analyze = screen.getByRole('button', { name: /analyze ingredients/i });
    await user.click(analyze);
    await user.click(await screen.findByRole('button', { name: /show summary/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/summary/i);
    expect(screen.getByRole('heading', { name: 'ExampleUnknown' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(screen.getByText(/loading summary/i)).toBeVisible();
    await user.click(analyze);
    await act(async () => { finishRetry(Response.json(MOCK_EXPLANATION)); });
    expect(screen.queryByText(MOCK_EXPLANATION.bullets[0].text)).toBeNull();
    expect(screen.getByRole('button', { name: /show summary/i })).toBeVisible();
  });

  it('links the hero action to the ingredient analyzer', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(MOCK_HEALTH)));
    render(<App />);

    const analyzer = screen.getByRole('region', { name: 'Ingredient analyzer' });
    const action = screen.getByRole('link', { name: 'Analyze a label' });
    expect(action).toHaveAttribute('href', '#' + analyzer.id);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
  });

  it('switches ingredient input modes with the arrow keys', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(MOCK_HEALTH)));
    const user = userEvent.setup();
    render(<App />);

    const text = screen.getByRole('tab', { name: /Type or Paste/i });
    const photo = screen.getByRole('tab', { name: /Scan Label Photo/i });
    await user.click(text);
    await user.keyboard('{ArrowRight}');
    expect(photo).toHaveFocus();
    expect(photo).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: /Scan Label Photo/i })).toBeInTheDocument();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps connection details out of the visited page and validates an empty form', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(MOCK_HEALTH), { status: 200 }),
    );

    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.stringMatching(/\/health$/), expect.anything()));
    expect(screen.getByRole('banner')).not.toHaveTextContent(/API connected|KB 0\.2\.0/);

    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/paste at least one ingredient/i);
  });

  it('keeps the ingredient draft when the API is offline and can retry after recovery', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Network unavailable'))
      .mockRejectedValueOnce(new TypeError('Network unavailable'))
      .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_HEALTH), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_ANALYSIS_INITIAL), { status: 200 }));
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText('Analysis is temporarily unavailable.')).toBeVisible();
    const input = screen.getByLabelText(/paste ingredient list/i);
    await user.type(input, 'Glycerin');
    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/your ingredients are still here/i);
    expect(input).toHaveValue('Glycerin');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByText('Analysis is temporarily unavailable.')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));
    expect(await screen.findByRole('region', { name: 'Analysis results' })).toBeVisible();
  });

  it('displays coverage summary, cards, unknown visibility, and opens EvidenceDrawer on citation click', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_HEALTH), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(MOCK_ANALYSIS_INITIAL), { status: 200 }),
      );

    const user = userEvent.setup();
    render(<App />);

    await user.type(
      screen.getByLabelText(/paste ingredient list/i),
      'Glycerin, Vitamin E, ExampleUnknown',
    );
    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Ingredient Coverage & Evidence Summary/i }),
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/No composite safety score by design/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'ExampleUnknown' })).toBeInTheDocument();

    const sourceButton = screen.getByRole('button', { name: /Source: CIR Panel \(2019\)/i });
    await user.click(sourceButton);

    const dialog = screen.getByRole('dialog', { name: /Verified Evidence & Source Audit/i });
    expect(dialog).toBeInTheDocument();
    expect(
      within(dialog).getByText('Safety Assessment of Glycerin as Used in Cosmetics'),
    ).toBeInTheDocument();

    const close = within(dialog).getByRole('button', { name: /close evidence drawer/i });
    const source = within(dialog).getByRole('link', { name: /open verified source/i });
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(source).toHaveFocus();
    await user.tab();
    expect(close).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sourceButton).toHaveFocus();
  });

  it('sends confirmed_resolutions when user confirms an ambiguous ingredient', async () => {
    const resolvedAfterConfirm: AnalyzeResponse = {
      ...MOCK_ANALYSIS_INITIAL,
      coverage_summary: {
        ...MOCK_ANALYSIS_INITIAL.coverage_summary,
        recognized_entries: 2,
        synonym_matches: 1,
        ambiguous_matches: 0,
      },
      entries: [
        MOCK_ANALYSIS_INITIAL.entries[0],
        {
          ...MOCK_ANALYSIS_INITIAL.entries[1],
          match_status: 'synonym_match',
          user_confirmed: true,
          matched_via: 'User-confirmed resolution to Tocopherol',
          canonical_ingredient: {
            id: 'ing_tocopherol',
            canonical_inci: 'Tocopherol',
            synonyms: ['Alpha-Tocopherol'],
            identifiers: {
              cas_number: '59-02-9',
              ec_number: '200-412-2',
              pubchem_cid: '14985',
              cosing_note: 'Antioxidant',
            },
            functions: ['antioxidant'],
            plain_summary: 'Lipid-soluble antioxidant form of vitamin E.',
            version: '1.0.0',
          },
          ambiguous_candidates: [],
        },
        MOCK_ANALYSIS_INITIAL.entries[2],
      ],
    };

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_HEALTH), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(MOCK_ANALYSIS_INITIAL), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(resolvedAfterConfirm), { status: 200 }),
      );

    const user = userEvent.setup();
    render(<App />);

    await user.type(
      screen.getByLabelText(/paste ingredient list/i),
      'Glycerin, Vitamin E, ExampleUnknown',
    );
    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));

    const confirmBtn = await screen.findByRole('button', { name: /Confirm as Tocopherol/i });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/Confirmed by You/i)).toBeInTheDocument();
    });

    const secondAnalyzeCall = fetchSpy.mock.calls[2];
    const requestInit = secondAnalyzeCall?.[1];
    expect(String(requestInit?.body)).toContain('"vitamin e":"ing_tocopherol"');
  });

  it('lets the user keep the printed name without accepting a suggested ingredient', async () => {
    const stearic = {
      ...MOCK_ANALYSIS_INITIAL.entries[1],
      original_text: 'Stearic',
      normalized_text: 'stearic',
      clarification_note: 'Possible full name: Stearic Acid.',
      ambiguous_candidates: [
        {
          ingredient_id: 'ing_stearic_acid',
          canonical_inci: 'Stearic Acid',
          reason: 'Incomplete name',
        },
      ],
    };
    const initial: AnalyzeResponse = {
      ...MOCK_ANALYSIS_INITIAL,
      entries: [stearic],
      coverage_summary: {
        total_entries: 1,
        unique_entries: 1,
        recognized_entries: 0,
        exact_matches: 0,
        synonym_matches: 0,
        ambiguous_matches: 1,
        unknown_entries: 0,
        duplicates_detected: 0,
      },
    };
    const kept: AnalyzeResponse = {
      ...initial,
      entries: [
        { ...stearic, match_status: 'unknown', user_confirmed: true, ambiguous_candidates: [] },
      ],
      coverage_summary: { ...initial.coverage_summary, ambiguous_matches: 0, unknown_entries: 1 },
    };
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_HEALTH)))
      .mockResolvedValueOnce(new Response(JSON.stringify(initial)))
      .mockResolvedValueOnce(new Response(JSON.stringify(kept)));
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByLabelText(/paste ingredient list/i), 'Stearic');
    await user.click(screen.getByRole('button', { name: /analyze ingredients/i }));
    await user.click(await screen.findByRole('button', { name: 'Keep as printed' }));
    await waitFor(() => expect(fetchSpy.mock.calls).toHaveLength(3));
    expect(JSON.parse(String(fetchSpy.mock.calls[2]?.[1]?.body))).toMatchObject({
      ingredients_text: 'Stearic',
      confirmed_resolutions: { stearic: '__unknown__' },
    });
    expect(screen.getByRole('heading', { name: 'Stearic' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Confirm as Stearic Acid/i }))
        .not.toBeInTheDocument();
    });
  });

  it('enforces mandatory OCR confirmation gate and highlights low-confidence tokens before analysis', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_HEALTH), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(MOCK_OCR_RESPONSE), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(MOCK_ANALYSIS_INITIAL), { status: 200 }),
      );

    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /Scan Label Photo/i }));

    const fileInput = screen.getByLabelText(/Upload ingredient label image/i);
    const fakePhoto = new File([new Uint8Array([137, 80, 78, 71])], 'label.png', {
      type: 'image/png',
    });
    await user.upload(fileInput, fakePhoto);

    // OCR result shown, low-confidence token flagged, and /api/analyze has NOT been called yet
    expect(
      await screen.findByText(/Review & Confirm Extracted Label Text/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Phenoxyethano1 \(68%\)/i)).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(2); // 1: /health, 2: /api/ocr/extract

    // User reviews/edits and explicitly confirms
    const ocrBox = screen.getByLabelText(/Editable extracted ingredient list/i);
    await user.click(screen.getByRole('button', { name: 'Use Phenoxyethanol' }));
    expect(ocrBox).toHaveValue('Glycerin, Vitamin E, Phenoxyethanol');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    await user.clear(ocrBox);
    await user.type(ocrBox, 'Glycerin, Vitamin E, ExampleUnknown');
    await user.click(screen.getByRole('button', { name: /Confirm Extracted Text & Analyze/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(3); // 3: /api/analyze called only after confirmation!
    });
    expect(
      await screen.findByRole('heading', { name: /Ingredient Coverage & Evidence Summary/i }),
    ).toBeInTheDocument();
  });

  it('records locally, retries the same clip and requires transcript confirmation', async () => {
    expect(speech.normalizeSpokenIngredientTranscript(
      'Aqua. Next, 1,2-Hexanediol, next ingredient Zinc Oxide.',
    )).toBe('Aqua, 1,2-Hexanediol, Zinc Oxide');

    const stopTrack = vi.fn();
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] });
    const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true, value: { getUserMedia },
    });
    class FakeRecorder {
      state = 'inactive';
      mimeType = 'audio/webm';
      onstart: (() => void) | null = null;
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() { this.state = 'recording'; this.onstart?.(); }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['fixture']) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    vi.stubGlobal('OfflineAudioContext', class {});
    const wav = new Blob(['converted fixture'], { type: 'audio/wav' });
    vi.spyOn(speech, 'recordingToWav').mockResolvedValue(wav);
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(MOCK_HEALTH))
      .mockRejectedValueOnce(new TypeError('Transport error'))
      .mockResolvedValueOnce(Response.json({
        transcript: 'Shea butter. Next, Zinc Oxide. Next, parfum.',
        quiet_audio: true, uncertain_words: ['parfum'],
      }))
      .mockResolvedValueOnce(Response.json(MOCK_ANALYSIS_INITIAL));

    try {
      const user = userEvent.setup();
      render(<App />);
      await user.click(screen.getByRole('tab', { name: /Voice Dictation/i }));
      await user.click(screen.getByRole('button', { name: /Start Voice Dictation/i }));
      expect(getUserMedia).toHaveBeenCalledWith({
        audio: expect.objectContaining({ autoGainControl: false, noiseSuppression: false }),
      });
      const confirm = screen.getByRole('button', { name: /Confirm Spoken List & Analyze/i });
      expect(confirm).toBeDisabled();
      await user.click(screen.getByRole('button', { name: /Stop Dictation/i }));
      await user.click(await screen.findByRole('button', { name: 'Retry clip' }));
      expect(stopTrack).toHaveBeenCalledTimes(1);
      expect(await screen.findByText(/check these words/i)).toHaveTextContent('parfum');
      expect(screen.getByLabelText(/review & edit spoken transcript/i)).toHaveValue(
        'Shea butter, Zinc Oxide, parfum',
      );
      expect(fetchSpy).toHaveBeenCalledTimes(3);
      for (const call of fetchSpy.mock.calls.slice(1, 3)) {
        expect(call[0]).toMatch(/\/api\/voice\/transcribe$/);
        expect(call[1]?.body).toBe(wav);
      }
      await user.click(confirm);
      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(4));
      expect(JSON.parse(String(fetchSpy.mock.lastCall?.[1]?.body)).ingredients_text)
        .toBe('Shea butter, Zinc Oxide, parfum');
    } finally {
      if (originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
      else Reflect.deleteProperty(navigator, 'mediaDevices');
    }
  });
});
