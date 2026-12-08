# Development Roadmap & Milestone Gates

**Operating Rule:** Deliver **one working, verified phase at a time**. Never advance to a later phase until all acceptance gates for the current phase pass and are recorded in `DEVELOPMENT_STATUS.md` and `HANDOVER.md`.

---

## Phase 0 — Initialization & Architecture *(Completed — Commit `23fa5dc`)*
- **Goal:** Audit workspace, environment, and master brief; establish persistent specs, scientific integrity policy, security requirements, ADRs, roadmap, and handover docs without writing premature application code.
- **Deliverables:** `README.md`, `AGENTS.md`, `HANDOVER.md`, `.gitignore`, and `docs/*` (`PROJECT_BRIEF`, `PRODUCT_REQUIREMENTS`, `ARCHITECTURE`, `DATABASE_DESIGN`, `DATA_SOURCE_STRATEGY`, `SCIENTIFIC_INTEGRITY`, `SECURITY_REQUIREMENTS`, `ROADMAP`, `DEFINITION_OF_DONE`, `DEVELOPMENT_STATUS`, `DECISIONS`, `BUILD_PROMPTS`).
- **Exit Gate:** Coherent architecture & differentiation plan, honest observed environment report, original briefs untouched, clean Git checkpoint plan ready.

---

## Phase 1 — Application Foundation *(Completed)*
- **Goal:** Scaffold clean, typed, security-hardened React (Vite + TypeScript + Tailwind CSS) frontend and Python (FastAPI + Pydantic v2) backend with live connectivity and baseline tests.
- **Deliverables:**
  - `backend/`: FastAPI app, `pydantic-settings` config, strict CORS, security headers middleware, typed `GET /health`, `.env.example`, Pytest setup, `uv`/venv reproducible dependencies.
  - `frontend/`: React + Vite + TypeScript (strict) + Tailwind CSS, calm editorial clinical theme (deep teal/slate), responsive shell + placeholder input page that checks `/health` cleanly, `.env.example`, Vitest setup.
  - `README.md` updated with exact verified local run & test commands.
- **Exit Gate:** Both servers start locally, frontend successfully reads `/health` from backend, `pytest` passes, `npm.cmd run build` and frontend tests pass, zero committed secrets.

---

## Phase 2 — Curated Ingredient Knowledge Base *(Stage 2A Completed; Stage 2B Scheduled After Phase 3)*
- **Goal:** Implement versioned Pydantic domain schemas, repository interface (`IngredientRepository`), local JSON storage, and automated scientific-integrity validation tests.
- **Stage 2A (Vertical Slice — 10 Verified Ingredients):** Verify real primary sources (PubChem, EU CosIng, CIR, SCCS, US FDA) for `Aqua`, `Glycerin`, `Niacinamide`, `Polysorbate 80`, `Phenoxyethanol`, `Tocopherol`, `Zinc Oxide`, `Titanium Dioxide`, `Sodium Hyaluronate`, `Dimethicone`.
- **Stage 2B (MVP Expansion — ~50 Verified Ingredients):** Expand to ~50 common sunscreen/skincare ingredients after Phase 3's end-to-end pipeline is proven on the first 10.
- **Exit Gate:** 100% schema & referential integrity tests passing; every factual claim links to a real verified source; zero fabricated DOIs/URLs/limits; zero `"draft"` records returned as verified; route of exposure and limitations explicitly populated.

---

## Phase 3 — Ingredient Identification & Analysis (Core MVP Release) *(Completed + Multi-Modal Photo/Camera OCR & Voice Input Integrated)*
- **Goal:** Complete the deterministic end-to-end pasted-list analysis workflow — proving LabelLens's differentiators **before** adding AI.
- **Deliverables:**
  - INCI-aware parser & normalizer (handles commas, semicolons, newlines, parentheticals like `Water (Aqua)` / `CI 77891 (Titanium Dioxide)`, chemical names like `1,2-Hexanediol`, slashes like `Caprylic/Capric Triglyceride`, duplicates, oversized/empty inputs).
  - Deterministic resolver (`exact_match`, `synonym_match`, `ambiguous` with user confirmation options, `unknown`).
  - `POST /api/analyze` with strict Pydantic validation, rate limiting, and structured error envelopes.
  - Responsive Results UI: Coverage Summary Banner (zero safety score!), Search/Filter bar, Expandable Ingredient Cards separating Hazard / Exposure Context / Evidence Strength / Limitations, Ambiguous Match Confirmation UI, and Slide-Over **Evidence Drawer** with clickable citations.
  - Complete Stage 2B expansion toward ~50 verified ingredients.
- **Exit Gate:** All acceptance tests in `LabelLens_Project_Brief.md` §07 pass; known/synonym/ambiguous/unknown/duplicate/empty/oversized inputs verified; desktop & mobile responsive UI tested; backend + frontend test suites green.

---

## Phase 4 — AI & Grounded RAG Integration
- **Goal:** Add optional, citation-verified plain-language AI explanations and follow-up Q&A with a guaranteed deterministic non-AI fallback.
- **Deliverables:**
  - PostgreSQL / Supabase + `pgvector` repository implementation (behind existing `IngredientRepository` protocol) + permitted evidence chunk ingestion.
  - Provider-agnostic LLM & embeddings interface (`LLMProvider` protocol).
  - Strict prompt-injection delimitation (untrusted input & retrieved passages isolated).
  - **Backend Citation Validator:** Verifies every cited `source_id` exists in retrieved sources; rejects or abstains on unsupported claims.
  - Non-AI fallback tested when provider is disabled, unconfigured, or returns errors.
- **Exit Gate:** Grounded responses with 100% valid claim-linked references, verified refusal/abstention on unsupported health/medical questions, prompt-injection defense tests, working non-AI fallback.

---

## Phase 5 — Context-Aware Scientific Assessment
- **Goal:** Deepen contextual reasoning using product category (`sunscreen` vs `skincare`), `leave_on` vs `rinse_off`, product form (`spray`/`powder` vs `cream`), and optional user-supplied concentration.
- **Deliverables:**
  - Context-aware claim filtering & prioritization (e.g., surface inhalation caveats for spray/powder mineral filters, note when dermal evidence applies to creams but not aerosols).
  - Explicit handling of conflicting findings and missing concentration caveats.
- **Exit Gate:** Automated tests verifying route separation (oral ≠ topical, aerosol ≠ cream), unknown concentration disclaimers, conflicting-evidence presentation, and zero fabricated risk scores.

---

## Phase 6 — OCR & Packaging Image Scanning *(Completed Early Per User Request — Integrated in Multi-Modal MVP)*
- **Goal:** Let users photograph or upload an ingredient label with a mandatory editable confirmation step before analysis.
- **Deliverables:**
  - Image upload validation (magic-byte type check, max size/dimension caps, ephemeral memory/temp handling, immediate cleanup).
  - Benchmarked OCR engine selection (evaluated on real cosmetic packaging photos).
  - Editable Confirmation UI highlighting low-confidence tokens and preserving original transcription; analysis blocked until user explicitly confirms.
- **Exit Gate:** Representative label test suite, safe file handling tests, mandatory confirmation gate verified.

---

## Phase 7 — Personalisation, Preferences & Product Comparison
- **Goal:** Add opt-in user accounts (Supabase Auth), voluntary ingredient avoidance lists, saved analyses, and transparent side-by-side comparison.
- **Deliverables:**
  - Opt-in Supabase Auth + PostgreSQL Row-Level Security (`auth.uid() = user_id`).
  - Sensitive preference consent flow, export, and hard-delete controls.
  - Side-by-side comparison view (shared ingredients, functional overlap, evidence coverage, user avoidance flags — **never declaring a "safer winner"**).
- **Exit Gate:** Access-isolation tests (user A cannot read user B), consent & deletion verified, zero medical/allergy diagnosis language.

---

## Phase 8 — Jurisdiction-Aware Regulatory Intelligence
- **Goal:** Surface versioned, dated regulatory status records across target jurisdictions (EU, US, India/CDSCO) separate from scientific evidence and user preferences.
- **Deliverables:**
  - Verified `RegulatoryRecord` dataset with effective dates, product-type applicability, max concentrations (where verified), and official source links.
  - Explicit `"unverified"` / `"outdated"` status states when current rules are not confirmed.
- **Exit Gate:** Verified regulatory records tested for jurisdiction accuracy, applicability boundaries, and honest unknown states.

---

## Phase 9 — UI/UX & Accessibility Refinement
- **Goal:** Elevate the product to portfolio-flagship quality in aesthetics, accessibility, and performance.
- **Deliverables:**
  - WCAG 2.1 AA audit (keyboard navigation, ARIA roles for expandable cards & Evidence Drawer, focus traps, color contrast).
  - Mobile ergonomics polish, smooth loading skeletons, empty/error state clarity, bundle size optimization.
- **Exit Gate:** Accessibility checks passing, responsive testing across mobile/tablet/desktop viewports, zero console errors.

---

## Phase 10 — Scientific, Security & Reliability Audit
- **Goal:** Perform a rigorous pre-release audit across every scientific claim, OWASP security vector, and failure mode.
- **Deliverables:**
  - Full source URL & provenance audit of the curated knowledge base.
  - Dependency vulnerability scan (`pip-audit`, `npm.cmd audit`), CORS/headers/rate-limit verification, prompt-injection regression tests, graceful degradation checks.
- **Exit Gate:** Audit checklist 100% documented and remediated (or explicitly listed in Known Limitations).

---

## Phase 11 — Deployment & Portfolio Showcase Release
- **Goal:** Deploy a reproducible, free/low-cost live application and polish the GitHub repository & portfolio presentation.
- **Deliverables:**
  - Dockerfiles / reproducible deployment configuration + GitHub Actions CI (`pytest`, `ruff`, `vitest`, `tsc`, Vite build).
  - Live demo deployment (using approved free-tier hosting) with sample sunscreen/skincare presets.
  - Portfolio-ready `README.md` with architecture diagram, screenshots, scientific methodology summary, honest limitations, and local setup instructions.
- **Exit Gate:** Reproducible deployment verified live, CI green on `main`, honest portfolio case study complete.
