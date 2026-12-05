# Architecture Decision Records (ADRs)

This log tracks key architectural, scientific, and engineering decisions made during the development of LabelLens so future sessions and AI models understand *why* things are built the way they are.

---

## ADR-001: Modular Monorepo Layout (`frontend/`, `backend/`, `data/`, `docs/`)
- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** LabelLens combines a React/TypeScript UI, a FastAPI/Python backend, a curated versioned knowledge base, and extensive documentation.
- **Decision:** Keep all components in a single clean GitHub repository with clear top-level boundaries (`frontend/`, `backend/`, `data/`, `docs/`).
- **Consequences:** Simplifies local setup, atomic commits linking schema + API + UI + docs, and provides a clear portfolio repository structure for reviewers.

## ADR-002: Local Versioned JSON Behind a Repository Protocol for MVP (Phases 1–3)
- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** The master brief targets PostgreSQL via Supabase long-term, while emphasizing avoiding premature infrastructure and paid services before the skincare MVP works end-to-end.
- **Decision:** Define an abstract Python `IngredientRepository` Protocol in Phase 2 and back it first with Git-versioned JSON files in `data/curated/` validated at startup and in CI. Implement `PostgresIngredientRepository` (+ `pgvector`) in Phase 4 without altering API routes or business logic.
- **Consequences:** Zero cloud setup friction for local testing and reviewers; full Git diff auditability on every curated scientific claim; clean upgrade path to Supabase.

## ADR-003: Atomic Claim-Level Provenance Schema
- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Existing ingredient checkers attach loose descriptions or unlinked bibliographies, making it impossible to verify which source supports which statement.
- **Decision:** Model scientific facts as atomic `Claim` records, each requiring a valid `source_id`, `supporting_passage`, `exposure_route`, `evidence_strength`, `evidence_rationale`, and `limitations`. Enforce referential integrity in Pytest CI.
- **Consequences:** Slightly more structured curation effort per ingredient, but makes "zero uncited claims" mechanically enforceable and serves as LabelLens's flagship differentiator.

## ADR-004: No Composite Product Safety Score
- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Many consumer apps attract clicks with red/yellow/green safety scores, which violates scientific toxicology principles when concentration, formulation, and exposure route are unknown.
- **Decision:** Permanently exclude aggregate safety scores, toxicity numbers, or safe/unsafe product badges from both the API schema and UI. Display Coverage Summaries, separated Hazard/Exposure/Evidence fields, and explicit uncertainty notes instead.
- **Consequences:** Stronger scientific credibility, clear differentiation from Yuka/EWG/Think Dirty, and alignment with regulatory toxicology standards.

## ADR-005: Python Dependency Management via `uv` / Isolated `.venv`
- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Local audit verified `Python 3.12.10` and `uv 0.12.1` are installed on Windows; global `pip install` pollutes system Python and breaks reproducibility.
- **Decision:** Use `uv` (with `pyproject.toml` and `uv.lock`) to manage the backend `.venv` cleanly in Phase 1+, keeping `pip`/`venv` instructions documented as a standard fallback.
- **Consequences:** Fast, deterministic, lockfile-pinned backend installs that match modern Python engineering standards.

## ADR-006: Windows PowerShell `npm.cmd` Convention
- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Local audit showed Windows PowerShell 5.1 ExecutionPolicy blocks `npm.ps1`, while `npm.cmd` (v11.19.0) executes cleanly without altering OS security policies.
- **Decision:** Use `npm.cmd` in automated terminal commands on Windows and document the note clearly for the developer in `README.md` and `HANDOVER.md`.
- **Consequences:** Zero friction during automated builds/tests without asking the user to weaken system PowerShell execution policy unless they choose to.
