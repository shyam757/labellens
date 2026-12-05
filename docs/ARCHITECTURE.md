# System Architecture

**Version:** 1.0 (Phase 0 Baseline)  
**Architectural Style:** Modular Monolith (Clear Frontend / Backend Separation, Interface-Backed Data & AI Layers)

---

## 1. High-Level Architecture

```mermaid
flowchart LR
    UI["React + Vite + TS + Tailwind UI"] -->|"JSON REST (HTTPS/CORS)"| API["FastAPI Backend + Pydantic v2"]
    API --> Parser["INCI-Aware Parser & Normalizer"]
    Parser --> Resolver["Deterministic Ingredient Resolver"]
    Resolver --> Repo["Knowledge Repository Interface"]
    Repo --> Seed["MVP: Versioned JSON Seed (Phases 1-3)"]
    Repo -.-> PG["Phase 4+: Supabase PostgreSQL + pgvector"]
    Resolver --> Assessor["Contextual Evidence Assembler"]
    Assessor --> OptionalAI["Phase 4+: Grounded LLM + Citation Validator"]
    Assessor -->|"Deterministic Fallback (Always Available)"| Response["Typed Analysis Response"]
    OptionalAI --> Response
    Response --> UI
```

---

## 2. Logical Processing Pipeline

### Core Text Pipeline (Phases 1–5)
1. **Browser Input:** User selects product context (`sunscreen` / `skincare`, optional leave-on/rinse-off, form, known concentrations) and pastes raw ingredient text.
2. **FastAPI Input Validation:** Pydantic v2 enforces payload size limits, allowed enums, max entry counts, and sanitized types.
3. **Parser & Normalizer:** Splits raw text without breaking meaningful INCI tokens (e.g., `Caprylic/Capric Triglyceride`, `CI 77891 (Titanium Dioxide)`, `1,2-Hexanediol`, `Sodium Acrylate/Sodium Acryloyldimethyl Taurate Copolymer`), preserves `original_text`, normalizes casing/punctuation for lookup, and flags duplicates.
4. **Deterministic Ingredient Resolver:** Resolves normalized tokens against the curated repository into strict match states: `exact_match`, `synonym_match`, `ambiguous` (returns candidate options for user confirmation; never auto-picks), or `unknown`.
5. **Curated Records & Evidence Retrieval:** Fetches verified `Ingredient`, `Claim`, and `EvidenceSource` records filtered by product category and exposure route.
6. **Contextual Assessment (Basic in Phase 3, Enhanced in Phase 5):** Separates intrinsic hazard, topical exposure context, evidence strength, and missing-data limitations. Never computes an aggregate safety score.
7. **Optional Grounded LLM Explanation (Phase 4+):** Synthesizes retrieved passages into plain language. Treated strictly as an optional enhancement — if disabled or unavailable, the deterministic structured response is returned intact.
8. **Citation Validation (Phase 4+):** Post-generation verifier asserts that every cited `source_id` exists in the retrieved set and blocks unsupported claims.
9. **Structured API Response → UI:** Rendered as Coverage Summary + Expandable Ingredient Cards + Slide-Over Evidence Drawer.

### Image / OCR Pipeline (Phase 6 — Future)
`Upload → Magic-byte & Size Validation → Temporary Memory/Ephemeral Processing → OCR Engine → Low-Confidence Span Tagging → Mandatory User Editable Confirmation Screen → Confirmed Text enters Core Text Pipeline`.

---

## 3. Target Repository Layout

```text
LabelLens/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI entrypoint, CORS, middleware, routers
│   │   ├── core/
│   │   │   ├── config.py           # Settings loaded via env vars (pydantic-settings)
│   │   │   └── security.py         # Headers, rate-limiting hooks, input constraints
│   │   ├── api/
│   │   │   └── routes/
│   │   │       ├── health.py       # GET /health
│   │   │       └── analyze.py      # POST /api/analyze (Phase 3+)
│   │   ├── schemas/                # Pydantic v2 request/response & domain models
│   │   ├── services/
│   │   │   ├── parser.py           # INCI-aware deterministic parser (Phase 3)
│   │   │   ├── resolver.py         # Exact/synonym/ambiguity matcher (Phase 3)
│   │   │   ├── analyzer.py         # Orchestrates pipeline & coverage stats (Phase 3)
│   │   │   └── llm/                # Provider-agnostic LLM + validator (Phase 4)
│   │   └── repositories/
│   │       ├── base.py             # Abstract IngredientRepository Protocol
│   │       └── json_repo.py        # Local versioned JSON implementation (Phases 2-3)
│   ├── tests/                      # Pytest unit, API, and scientific-integrity tests
│   ├── pyproject.toml              # Python dependencies & tool config (ruff, pytest)
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/                    # Typed HTTP client & error handling
│   │   ├── components/             # InputForm, CoverageSummary, IngredientCard, EvidenceDrawer
│   │   ├── pages/                  # Home / Analyze pages
│   │   ├── types/                  # TypeScript types mirroring backend OpenAPI schemas
│   │   └── utils/                  # Formatting & client-side filtering helpers
│   ├── tests/                      # Vitest + React Testing Library tests
│   ├── package.json
│   └── .env.example
├── data/
│   └── curated/
│       ├── sources.json            # Verified EvidenceSource registry
│       ├── ingredients.json        # Verified Ingredient records
│       └── claims.json             # Claim-level provenance links
└── docs/                           # Persistent architecture, integrity & handover docs
```

---

## 4. Initial API Contract (Proposed for Phases 1–3)

### `GET /health` (Phase 1)
Returns service liveness and non-sensitive build metadata.
```json
{
  "status": "ok",
  "service": "labellens-api",
  "version": "0.1.0",
  "knowledge_base_version": "unloaded"
}
```

### `POST /api/analyze` (Phase 3)
**Request Body:**
```json
{
  "ingredients_text": "Aqua, Glycerin, Zinc Oxide, ExampleUnknown",
  "product_context": {
    "category": "sunscreen",
    "leave_on": true,
    "product_form": "cream",
    "known_concentrations": {}
  },
  "confirmed_resolutions": {}
}
```

**Response Body (Structured Summary):**
- `analysis_id`: UUID (ephemeral in MVP)
- `knowledge_base_version`: string
- `product_context`: echoed validated context
- `coverage_summary`: `{ total_entries, unique_entries, exact_matches, synonym_matches, ambiguous_matches, unknown_entries, duplicates_detected }`
- `global_limitations`: list of explicit statements (e.g., unknown concentrations cannot establish product safety or SPF)
- `entries`: ordered array matching user input, each containing:
  - `position`, `original_text`, `normalized_text`, `is_duplicate`
  - `match_status`: `"exact_match" | "synonym_match" | "ambiguous" | "unknown"`
  - `canonical_ingredient`: object or `null` (includes `id`, `canonical_inci`, `synonyms`, `functions`, `plain_summary`, `record_status`, `version`)
  - `ambiguous_candidates`: list of candidate `{ id, canonical_inci, reason }` when `match_status == "ambiguous"`
  - `claims`: array of claim-linked objects (`claim_type`, `statement`, `exposure_route`, `exposure_context`, `evidence_strength`, `limitations`, `source_ids`)
  - `sources`: map/list of full `EvidenceSource` objects referenced by `claims`
  - `uncertainty_notes`: list of missing/inapplicable/conflicting evidence notes

**Standard Error Envelope:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable explanation",
    "details": []
  }
}
```

---

## 5. Trust Boundaries & Untrusted Data Isolation

1. **User Input Boundary:** Raw pasted ingredient text and uploaded images are strictly untrusted. Never execute, interpolate into raw SQL, or inject unescaped into HTML or LLM system prompts.
2. **External Evidence Boundary (Phase 4+):** Retrieved scientific abstracts/passages are treated as untrusted data wrapped in strict delimiters in LLM prompts so embedded prompt-injection text cannot override system rules.
3. **Graceful Degradation:** External AI or database outages must never cause silent fabrication. The API either falls back to deterministic curated facts or returns an explicit, user-friendly error state.
