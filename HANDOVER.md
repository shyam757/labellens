# HANDOVER.md — Cross-Session & Cross-Model Continuity

**Last Updated:** 2026-12-05  
**Current Phase:** Phase 0 — Initialization & Architecture (**Complete — Ready for User Review**)  
**Next Recommended Phase:** Phase 1 — Application Foundation

---

## 1. Verified Workspace State

- **Repository Root:** `c:\Users\USER\OneDrive\Desktop\LabelLens`
- **Git Status:** Not yet initialized (no `.git` directory; global `git config user.name` and `user.email` are currently unset).
- **Original Briefs Preserved:**
  - `LabelLens_Project_Brief.md` (untouched)
  - `LabelLens_Project_Brief.pdf` (untouched; 8 pages, identical text to `.md`, teal/slate visual tone)
- **Application Code:** None yet (by design — Phase 0 gate forbids premature scaffolding).
- **Documentation Created in Phase 0:**
  - `README.md`, `AGENTS.md`, `HANDOVER.md`, `.gitignore`
  - `docs/PROJECT_BRIEF.md`, `docs/PRODUCT_REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md`, `docs/DATA_SOURCE_STRATEGY.md`, `docs/SCIENTIFIC_INTEGRITY.md`, `docs/SECURITY_REQUIREMENTS.md`, `docs/ROADMAP.md`, `docs/DEFINITION_OF_DONE.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/DECISIONS.md`, `docs/BUILD_PROMPTS.md`

## 2. Verified Local Environment (Windows / PowerShell 5.1)

| Tool | Observed Version | Notes |
| :--- | :--- | :--- |
| Git | `2.55.0.windows.3` | `user.name` and `user.email` need to be configured before committing |
| Python | `3.12.10` | `pip 25.0.1` available |
| `uv` | `0.12.1` | Installed at `C:\Users\USER\.local\bin\uv.exe` — recommended for backend venv |
| Node.js | `v26.8.1` | Installed |
| `npm` | `11.19.0` (via `npm.cmd`) | PowerShell ExecutionPolicy blocks `npm.ps1`; use `npm.cmd` in scripts/commands |
| Docker | `29.6.2` | Installed (not required for Phases 1–3) |

## 3. Open Blockers / Prerequisites Before Phase 1 Commit

1. **Git Identity & Repo Init:** User should decide whether to initialize Git (`git init`) and set local/global `user.name` and `user.email` so Phase 0 can be committed as the baseline checkpoint.
2. **PowerShell `npm` Note:** Either run `npm.cmd` in commands or let the user optionally set `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` if they prefer plain `npm`.

## 4. Key Architectural Decisions Made in Phase 0

See [docs/DECISIONS.md](docs/DECISIONS.md) for full ADRs:
- **ADR-001:** Monorepo layout (`backend/`, `frontend/`, `data/`, `docs/`)
- **ADR-002:** Versioned local JSON knowledge base behind a Repository Protocol for Phases 1–3, migrating cleanly to PostgreSQL/Supabase in Phase 4+
- **ADR-003:** Atomic claim-level provenance schema enforcing zero uncited factual claims in CI/tests
- **ADR-004:** Strict separation of Hazard, Exposure Context, Evidence Strength, and Regulatory Status (no composite product safety score)
- **ADR-005:** Python virtual environment managed via `uv` (or `python -m venv`) with zero global `pip install`

## 5. Next Action for Next Session / Agent

Wait for user review and approval of Phase 0. Once approved, begin **Phase 1 — Application Foundation** using the Phase 1 prompt in [docs/BUILD_PROMPTS.md](docs/BUILD_PROMPTS.md).
