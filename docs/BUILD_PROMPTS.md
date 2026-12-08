# LabelLens — Professional & Security-Hardened Build Prompt Playbook

Use these phase-by-phase prompts in order—either in this conversation or in any fresh conversation with any AI coding model. Because all persistent context lives in `AGENTS.md`, `HANDOVER.md`, and `docs/`, every prompt guarantees continuity, clean architecture, scientific integrity, and portfolio-grade engineering.

> **Golden Rule:** Never run the next phase's prompt until the current phase's tests pass, documentation is updated, and you have reviewed the results and created a Git checkpoint.

---

## Pre-Phase 1 Setup (One-Time Local Git Setup — Run Yourself)

Before starting Phase 1, initialize Git so every phase has a clean commit history on GitHub:
```powershell
git init -b main
git config user.name "Your Name"
git config user.email "your.email@example.com"
git add .
git commit -m "docs(phase-0): initialize architecture, scientific integrity, security & roadmap docs"
```

---

## Phase 1 Prompt — Application Foundation (React/TS/Tailwind + FastAPI)
**Recommended Model:** `Gemini 4 Neon (Medium)` *(or `Carbon (Medium)`)*

```text
Read AGENTS.md, HANDOVER.md, docs/DEVELOPMENT_STATUS.md, docs/ARCHITECTURE.md, docs/SECURITY_REQUIREMENTS.md, and docs/DEFINITION_OF_DONE.md.

Verify Phase 0 state first without overwriting any existing docs or the original brief files.

Now execute ONLY Phase 1 — Application Foundation:
1. Scaffold `backend/` using Python 3.12, `uv` (with `pyproject.toml` and `.venv`), FastAPI, Pydantic v2, `pydantic-settings`, and Pytest:
   - Modular structure: `app/main.py`, `app/core/config.py`, `app/core/security.py`, `app/api/routes/health.py`, `app/schemas/health.py`.
   - Implement `GET /health` returning typed JSON (`status`, `service`, `version`, `knowledge_base_version`).
   - Add strict environment-driven CORS (`ALLOWED_ORIGINS` defaulting to `http://localhost:5173`), safe HTTP security headers middleware (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), and a consistent typed error envelope (no stack traces leaked).
   - Provide `backend/.env.example` (never commit `.env`).
   - Add Pytest tests verifying `/health`, CORS behavior, security headers, and unknown-route error handling.
2. Scaffold `frontend/` using Vite + React + TypeScript (strict mode) + Tailwind CSS + Vitest + React Testing Library:
   - Establish LabelLens's calm, editorial clinical visual identity (deep teal `#0E6B62` accent, clean slate neutrals, high-contrast accessible typography — zero fear-based badges or red/green danger traffic lights).
   - Build a responsive Home / Analyze shell with a product-context selector (`Sunscreen` / `Skincare`), pasted ingredient textarea, clear empty/loading/error states, and a subtle live API connection status indicator calling `GET /health`.
   - Provide `frontend/.env.example` (`VITE_API_BASE_URL=http://localhost:8000`).
   - Add baseline Vitest tests verifying initial render and mocked `/health` states (connected vs. backend offline).
3. Do NOT implement the ingredient knowledge base, parser, `/api/analyze`, AI, or OCR yet (those belong to Phases 2–6).
4. Run and report exact commands and observed outputs for: backend `pytest`, frontend type-check (`tsc`), frontend tests, frontend production build (`npm.cmd run build`), and a live smoke test confirming both servers start and communicate.
5. Update `README.md` (with verified local setup commands), `docs/DEVELOPMENT_STATUS.md`, `docs/DECISIONS.md` (if needed), and `HANDOVER.md`. Stop at the Phase 1 gate for my review.
```

---

## Phase 2A Prompt — Curated Knowledge Base Schema & First 10 Verified Ingredients
**Recommended Model:** `Gemini 4 Carbon (Medium or High)` — *foundational schema & primary toxicology/regulatory source verification*

```text
Read AGENTS.md, HANDOVER.md, docs/DATABASE_DESIGN.md, docs/DATA_SOURCE_STRATEGY.md, and docs/SCIENTIFIC_INTEGRITY.md.

Verify Phase 1 tests and build still pass before editing.

Now execute ONLY Phase 2A — Curated Knowledge Base (Schema + 10 Verified Starter Ingredients):
1. Define strict Pydantic v2 models in `backend/app/schemas/knowledge.py`:
   - `EvidenceSource`, `Ingredient`, `Claim`, `KnowledgeBaseBundle`.
   - Enforce at schema level: every `Claim` MUST have a non-empty `source_id`, `supporting_passage`, `exposure_route` (`topical|oral|inhalation|ocular|systemic|not_applicable`), `evidence_strength` (`strong|moderate|limited|insufficient|not_applicable`), `evidence_rationale`, `limitations`, and `review_status`.
   - Enforce strict separation between `hazard`, `exposure_risk_context`, `function`, `benefit`, `conflicting_finding`, and `uncertainty` claim categories.
   - Deliberately omit any aggregate safety score or toxicity rating field.
2. Implement the repository abstraction (`backend/app/repositories/base.py` Protocol + `backend/app/repositories/json_repo.py`) reading from `data/curated/` (`sources.json`, `ingredients.json`, `claims.json`). Only `"reviewed"` records may be served by public lookup methods.
3. Curate and verify the 10 starter ingredients from the master brief using real, verifiable primary sources (PubChem, EU CosIng, EU SCCS, CIR, US FDA) — verify exact URLs/IDs/dates before writing:
   `Aqua`, `Glycerin`, `Niacinamide`, `Polysorbate 80`, `Phenoxyethanol`, `Tocopherol`, `Zinc Oxide`, `Titanium Dioxide`, `Sodium Hyaluronate`, `Dimethicone`.
   - Pay special attention to route separation (e.g., `Titanium Dioxide` and `Zinc Oxide` aerosol/inhalation vs. topical cream exposure), concentration caveats (`Phenoxyethanol`), and verified synonyms (e.g., `Water`/`Eau` for `Aqua`, `CI 77891` for `Titanium Dioxide`, `Vitamin B3` for `Niacinamide`).
   - CRITICAL: Never fabricate citations, DOIs, quotes, or regulatory limits. If a specific detail cannot be directly verified from a primary source during this step, leave it out or explicitly mark it unavailable/uncertain.
4. Write a comprehensive Pytest scientific-integrity test suite (`backend/tests/test_knowledge_integrity.py`) that fails if:
   - Any JSON file fails Pydantic validation.
   - Any claim references a missing `source_id` or `ingredient_id`.
   - Any `"draft"` ingredient or claim is returned by verified repository methods.
   - Any source lacks a real URL/DOI or access date.
   - Any synonym collides silently across distinct ingredients without explicit ambiguity handling.
5. Wire `/health` to report the loaded `knowledge_base_version` and reviewed ingredient count.
6. Run all tests, report exact results, update `docs/DEVELOPMENT_STATUS.md` and `HANDOVER.md`, and stop for my review.
```

---

## Phase 3 Prompt — Deterministic Parser, Matcher, `/api/analyze` & Evidence-First Results UI (MVP)
**Recommended Model:** `Gemini 4 Carbon (Medium)` *(or `Neon (High)`)* — *complex INCI parsing edge cases, ambiguity state flow & MVP wiring*

```text
Read AGENTS.md, HANDOVER.md, docs/PRODUCT_REQUIREMENTS.md, docs/ARCHITECTURE.md, docs/SCIENTIFIC_INTEGRITY.md, and docs/SECURITY_REQUIREMENTS.md.

Verify Phase 1–2A tests pass before editing.

Now execute ONLY Phase 3 — Ingredient Identification & Analysis (End-to-End Deterministic MVP):
1. Backend INCI-Aware Parser (`backend/app/services/parser.py`):
   - Handle comma-, semicolon-, and newline-separated inputs, messy whitespace, trailing periods, and "Ingredients:" prefixes.
   - Do NOT naively split inside chemical names or parenthetical qualifiers (e.g., `1,2-Hexanediol`, `Caprylic/Capric Triglyceride`, `CI 77891 (Titanium Dioxide)`, `Water (Aqua)`, `PEG-100 Stearate`).
   - Preserve `original_text` verbatim, compute normalized lookup keys, detect duplicates without dropping them, and use linear-time regexes (ReDoS-safe).
2. Backend Deterministic Resolver (`backend/app/services/resolver.py`):
   - Classify each entry strictly as `exact_match`, `synonym_match`, `ambiguous`, or `unknown`.
   - Never silently auto-accept fuzzy spelling guesses: close spelling candidates or ambiguous aliases (e.g., `Vitamin E` when both `Tocopherol` and `Tocopheryl Acetate` could be meant) must return `match_status="ambiguous"` with explicit candidate options and support user confirmation via `confirmed_resolutions`.
   - Unknown entries must remain visible with empty claims and clear uncertainty notes.
3. Backend Endpoint `POST /api/analyze` (`backend/app/api/routes/analyze.py`):
   - Strict Pydantic request validation (`extra="forbid"`, max `10,000` chars, max `200` entries, explicit empty-input validation).
   - Lightweight in-memory rate limiter (configurable via env, disabled cleanly in unit tests if needed).
   - Return Coverage Summary (never a safety score), global limitations (e.g., unknown concentrations cannot establish product safety or SPF), per-entry results, claim-linked sources, and uncertainty notes.
4. Frontend Results Experience (`frontend/src/`):
   - Wire Analyze form (with realistic sample sunscreen & skincare quick-fill buttons clearly labeled as examples) to `POST /api/analyze`.
   - Build `CoverageSummary` banner (total, exact, synonym, ambiguous, unknown, duplicates + explicit "What an ingredient list cannot tell you" notice).
   - Build interactive Search & Match-Status Filter bar.
   - Build expandable `IngredientCard` components showing: Original Label Text, Canonical INCI Name, Match Badge, Functions, Plain-Language Summary, visually distinct sections for Documented Benefits / Hazard Info / Exposure Context / Evidence Strength / Limitations, and clickable inline citation chips.
   - Build Ambiguous Match Confirmation control allowing the user to select a candidate and re-run with `confirmed_resolutions`.
   - Build a clean Slide-Over `EvidenceDrawer` showing full `EvidenceSource` details (title, org/authors, publication date, URL/DOI link, supporting passage, exposure route, evidence rationale, and applicability limits).
   - Ensure full desktop + mobile responsiveness and accessible keyboard/ARIA support.
5. Testing:
   - Backend Pytest suite covering every acceptance test in `LabelLens_Project_Brief.md` §07 (canonical + synonym resolution, ambiguous non-silent behavior, unknown visibility, `1,2-Hexanediol` / parenthetical parsing, duplicates, empty input, oversized payload rejection, oral vs. topical separation, no safety score field).
   - Frontend Vitest tests covering form submission, CoverageSummary, IngredientCard expansion, EvidenceDrawer open/close, ambiguous confirmation, and API error/loading states.
6. Run all backend & frontend checks, report exact outputs, update docs (`DEVELOPMENT_STATUS.md`, `HANDOVER.md`, `README.md`), and stop for my review (before Phase 2B expansion to ~50 ingredients).
```

---

## Phase 2B Prompt — Expand Curated Knowledge Base Toward ~50 Verified Ingredients
**Recommended Model:** `Gemini 4 Neon (Medium)` *(or `Orchestrator`)* — *structured batch curation using Phase 2A's verified schema & integrity tests*

```text
Read AGENTS.md, HANDOVER.md, docs/DATA_SOURCE_STRATEGY.md, and docs/SCIENTIFIC_INTEGRITY.md.

Verify Phase 3 tests pass before editing.

Now execute ONLY Phase 2B — Curated Knowledge Base Expansion (~50 Verified Ingredients):
1. Expand `data/curated/` from 10 verified ingredients toward ~50 high-frequency sunscreen and skincare ingredients across solvents/humectants, mineral & chemical UV filters, emollients/occlusives, emulsifiers/surfactants, preservatives/chelators, common actives, and fragrance/sensitizer transparency examples (see `docs/DATA_SOURCE_STRATEGY.md` Stage B).
2. Work in disciplined verified batches (e.g., 10–15 ingredients per batch) and verify every single source URL/ID/date against authoritative primary sources (PubChem, EU CosIng, EU SCCS, CIR, US FDA).
3. Never fabricate citations, DOIs, or regulatory limits. Tag every claim with accurate `exposure_route`, `evidence_strength`, `evidence_rationale`, and `limitations`.
4. Run the full `pytest` scientific-integrity suite and frontend build/tests to prove zero broken links, zero schema errors, and zero ambiguous alias collisions.
5. Update `docs/DEVELOPMENT_STATUS.md` (exact verified ingredient count and source count) and `HANDOVER.md`. Stop for my review.
```

---

## Phase 4 Prompt — Grounded AI, Retrieval & Citation Validation (With Non-AI Fallback)
**Recommended Model:** `Gemini 4 Carbon (High)` — *security-critical prompt-injection isolation, RAG abstraction & zero-hallucination citation validator*

```text
Read AGENTS.md, HANDOVER.md, docs/ARCHITECTURE.md, docs/DATABASE_DESIGN.md, docs/SCIENTIFIC_INTEGRITY.md, and docs/SECURITY_REQUIREMENTS.md.

Verify existing Phase 1–3 tests pass before editing.

Now execute ONLY Phase 4 — AI & Grounded RAG Integration:
1. Before introducing any external service or API key, confirm free/local defaults and keep all paid services disabled unless explicitly approved.
2. Implement a clean `LLMProvider` Protocol (`backend/app/services/llm/base.py`) with a `DisabledLLMProvider` (default non-AI fallback) and one pluggable provider adapter configured strictly via environment variables.
3. Implement `PostgresIngredientRepository` (+ `pgvector` evidence chunk retrieval) alongside `JsonIngredientRepository` behind the existing `IngredientRepository` Protocol, with migration scripts and clear local/Supabase setup docs (keeping local JSON fallback functional for zero-config development and tests).
4. Build the Grounded Explanation pipeline:
   - Retrieve ONLY `"reviewed"` claims and evidence passages matching the resolved ingredients and exposure context.
   - Wrap user input and retrieved passages in strict untrusted-data delimiters to mitigate prompt injection.
   - Require structured JSON output mapping each explanatory bullet to explicit `source_ids`.
   - Implement a **strict Backend Citation Validator** (`backend/app/services/llm/citation_validator.py`) that verifies every `source_id` exists in the retrieved bundle, rejects fabricated IDs or unsupported health/medical verdicts, and falls back gracefully to deterministic curated facts or an explicit "insufficient evidence" statement.
5. Write Pytest suites using mocked LLM responses testing: valid grounded synthesis, hallucinated `source_id` rejection, prompt-injection payload resistance, refusal of medical diagnosis questions, and seamless non-AI fallback when provider is offline/disabled.
6. Update frontend to display an optional "Plain-Language Grounded Summary" clearly badged with cited sources (and seamlessly hidden/fallback when AI is disabled).
7. Run all tests, report exact results, update docs & `HANDOVER.md`, and stop for my review.
```

---

## Phase 5 Prompt — Context-Aware Scientific Assessment
**Recommended Model:** `Gemini 4 Carbon (Medium)` — *nuanced exposure-route separation (spray/inhalation vs. cream) & uncertainty logic*

```text
Read AGENTS.md, HANDOVER.md, docs/SCIENTIFIC_INTEGRITY.md, and docs/ARCHITECTURE.md.

Verify all existing tests pass before editing.

Now execute ONLY Phase 5 — Context-Aware Scientific Assessment:
1. Enhance `backend/app/services/assessor.py` so analysis adapts transparently to `product_context` (`category`: sunscreen vs skincare, `leave_on` vs `rinse_off`, `product_form`: cream/gel/serum/spray/powder, optional `known_concentrations`):
   - Prioritize topical leave-on/rinse-off evidence matching the user's context.
   - Surface explicit inhalation/aerosol applicability warnings when `product_form` is `spray` or `powder` for relevant mineral/particulate ingredients (e.g., `Zinc Oxide`, `Titanium Dioxide`) while clearly explaining that dermal cream findings do not cover inhalation.
   - Explicitly flag oral/in vitro findings as indirect and non-equivalent to topical cosmetic risk.
   - Explicitly surface conflicting evidence and missing concentration caveats without generating any composite score.
2. Add focused Pytest regression tests covering route separation, spray vs. cream differentiation, unknown vs. supplied concentration messaging, and conflicting evidence display.
3. Update frontend context controls and IngredientCard context badges so users immediately see *why* context changed the displayed caveats.
4. Run all tests, update docs & `HANDOVER.md`, and stop for my review.
```

---

## Phase 6 Prompt — Secure OCR & Mandatory Editable Label Confirmation
**Recommended Model:** `Gemini 4 Neon (Medium or High)` — *upload magic-byte validation, OCR integration & interactive confirmation UI*

```text
Read AGENTS.md, HANDOVER.md, docs/PRODUCT_REQUIREMENTS.md, docs/SECURITY_REQUIREMENTS.md, and docs/ARCHITECTURE.md.

Verify all existing tests pass before editing.

Now execute ONLY Phase 6 — OCR & Image Scanning:
1. Evaluate and document a free/open-source OCR approach suitable for cosmetic packaging labels (document benchmark findings on sample label text/images in `docs/DECISIONS.md` before finalizing).
2. Implement `POST /api/ocr/extract`:
   - Enforce strict image security: magic-byte verification (JPEG/PNG/WebP only), max file size (e.g., 5 MB), max pixel dimensions (decompression bomb guard), rate limiting, and ephemeral in-memory/temp cleanup with zero persistent storage of uploaded user photos.
   - Return raw transcription, parsed candidate lines, and per-token confidence metadata.
3. Build the Frontend Upload + **Mandatory Editable Confirmation Screen**:
   - Highlight low-confidence tokens clearly.
   - Preserve original transcription for comparison.
   - Block running `/api/analyze` until the user explicitly reviews and confirms the extracted ingredient list.
4. Write backend security tests (invalid MIME/magic bytes, oversized files, malformed uploads) and frontend confirmation-flow tests.
5. Run all checks, update docs & `HANDOVER.md`, and stop for my review.
```

---

## Phase 7 Prompt — Optional Personalisation, Sensitive Preferences & Transparent Comparison
**Recommended Model:** `Gemini 4 Neon (High)` *(switch to `Carbon` only if debugging complex RLS edge cases)*

```text
Read AGENTS.md, HANDOVER.md, docs/DATABASE_DESIGN.md, docs/SECURITY_REQUIREMENTS.md, and docs/SCIENTIFIC_INTEGRITY.md.

Verify all existing tests pass before editing.

Now execute ONLY Phase 7 — Personalisation & Product Comparison:
1. Keep anonymous core analysis 100% functional with zero login wall.
2. Add opt-in authentication (Supabase Auth) + PostgreSQL Row-Level Security (`auth.uid() = user_id`) for:
   - Voluntary ingredient avoidance preferences (treated as sensitive health-adjacent data: explicit consent banner, non-diagnostic disclaimer, no allergy prediction, never logged in plain server logs, full JSON export and permanent hard-delete controls).
   - Saved analysis history & bookmarks.
3. Build **Side-by-Side Product Comparison**:
   - Compare two ingredient lists across shared ingredients, functional overlap, evidence coverage, and user-selected avoidance flags.
   - NEVER declare a "safer winner" or rank products by toxicity.
4. Write access-isolation tests (User A cannot view/modify/delete User B's records), deletion tests, and comparison UI tests.
5. Run all checks, update docs & `HANDOVER.md`, and stop for my review.
```

---

## Phase 8 Prompt — Versioned Jurisdiction-Aware Regulatory Intelligence
**Recommended Model:** `Gemini 4 Neon (Medium)` — *structured regulatory schema & verified EU/US/India rules*

```text
Read AGENTS.md, HANDOVER.md, docs/DATABASE_DESIGN.md, docs/DATA_SOURCE_STRATEGY.md, and docs/SCIENTIFIC_INTEGRITY.md.

Verify all existing tests pass before editing.

Now execute ONLY Phase 8 — Regulatory Intelligence:
1. Implement versioned `RegulatoryRecord` storage and API responses for verified jurisdictions (`EU`, `US`, `IN`/CDSCO) with official source links, applicable product types, verified max concentrations/conditions, `effective_date`, and `last_checked_date`.
2. Explicitly show `"Unverified / Not Checked"` when a jurisdiction record is absent or outdated — never infer compliance or invent regulatory limits.
3. Visually separate the **Regulatory Status** tab/section in the UI from Scientific Evidence and Personal Preferences, with an explicit note that regulatory permission ≠ universal safety.
4. Add Pytest tests verifying jurisdiction filtering, applicability boundaries, and unknown-status behavior.
5. Run all checks, update docs & `HANDOVER.md`, and stop for my review.
```

---

## Phases 9–11 Prompt — UI/UX Polish, Security & Scientific Audit, and Portfolio Deployment
**Recommended Model:**
- **Phase 9 (UI/UX & WCAG Polish):** `Gemini 4 Neon (Medium)` *(+ `Hydrogen` for minor visual tweaks)*
- **Phase 10 (Scientific & Security Audit):** `Gemini 4 Carbon (High)`
- **Phase 11 (Docker, CI & Portfolio Release):** `Gemini 4 Neon (Medium)` *(+ `Hydrogen` for final README/copy tweaks)*

```text
Read AGENTS.md, HANDOVER.md, docs/SCIENTIFIC_INTEGRITY.md, docs/SECURITY_REQUIREMENTS.md, and docs/DEFINITION_OF_DONE.md.

Execute Phases 9, 10, and 11 sequentially, reporting results after each gate:

- **Phase 9 (UI/UX & Accessibility Polish):**
  Run a WCAG 2.1 AA accessibility review (keyboard navigation, focus management in EvidenceDrawer, ARIA attributes, color contrast), polish mobile layouts and loading/error states, and verify zero console warnings/errors.

- **Phase 10 (Scientific, Security & Reliability Audit):**
  1. Audit all curated claims and source URLs for provenance completeness and absence of fabricated data.
  2. Run dependency vulnerability scans (`pip-audit`, `npm.cmd audit`), verify security headers, CORS restrictions, rate limits, input size caps, and prompt-injection tests.
  3. Verify graceful failure modes when backend/AI/DB are unavailable.
  4. Document any remaining limitations honestly in `README.md`.

- **Phase 11 (Reproducible Deployment & Portfolio Presentation):**
  1. Add clean `Dockerfile`s, `docker-compose.yml`, and `.github/workflows/ci.yml` running backend `pytest` + `ruff` and frontend `tsc` + `vitest` + `vite build`.
  2. Prepare free-tier deployment configs (ask my approval before deploying to any external host or creating cloud accounts).
  3. Polish `README.md` into a flagship GitHub portfolio showcase: problem & differentiation, architecture diagram, scientific integrity methodology, security design, test coverage, screenshots/GIF placeholders, local setup, and honest limitations.
  4. Update `docs/DEVELOPMENT_STATUS.md` and `HANDOVER.md` with final verified command outputs.
```
