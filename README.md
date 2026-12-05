# LabelLens

**Know what's inside.**

> An evidence-first, context-aware cosmetic ingredient intelligence platform — built to replace fear-based safety scores with claim-level scientific provenance, clear exposure context, and honest uncertainty.

---

## Current Status

- **Active Phase:** Phase 0 — Initialization & Architecture (**Completed**, awaiting review to begin Phase 1)
- **Implementation State:** Architecture, scientific integrity policies, security requirements, database design, roadmap, and handover documentation are established. No frontend or backend application code has been written yet.
- **Live Tracker:** See [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md) and [HANDOVER.md](HANDOVER.md).

---

## Why LabelLens Is Different

Most cosmetic ingredient checkers rely on opaque red/yellow/green ratings, outdated static lists, or unverified AI summaries that conflate **chemical hazard** with **real-world topical risk**. LabelLens takes a fundamentally different engineering and scientific approach:

1. **Claim-Level Provenance (Zero Uncited Claims):** Every scientific statement (function, documented benefit, documented concern, regulatory note) is stored as an atomic claim linked to a verified source ID, supporting passage/summary, publication/assessment date, route of exposure, and an explicit evidence strength rubric (`strong` / `moderate` / `limited` / `insufficient`).
2. **Hazard vs. Exposure-Risk Separation:** Intrinsic chemical hazard is structurally separated from actual topical exposure context (leave-on vs. rinse-off, product form, concentration). Oral or inhalation studies are explicitly labeled and never presented as topical cosmetic risk.
3. **Honest Coverage & Uncertainty (No Fake Safety Scores):** LabelLens never generates an aggregate "85/100 Safe" score or finished-product verdict from an ingredient list. Instead, it reports a transparent **Coverage Summary** (Exact Match, Recognized Synonym, Ambiguous — Needs Confirmation, Unknown) and explicitly states what cannot be inferred (such as concentration, formulation pH, SPF efficacy, or personal allergy risk).
4. **Deterministic-First with Citation-Verified AI (Later Phase):** Core parsing, matching, and cited fact retrieval work deterministically with zero AI dependency. When optional RAG explanations are introduced in Phase 4, the backend validates that every cited source ID comes strictly from retrieved approved records and blocks unsupported claims.
5. **Security & Privacy by Design:** Untrusted user inputs and external texts are strictly isolated against prompt injection, secrets stay out of Git, and optional sensitive user preferences (e.g., personal sensitivities) and label photos follow strict minimization and ownership controls.

---

## Planned Technology Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend** | React + Vite + TypeScript + Tailwind CSS | Fast, strict typing, accessible mobile-first UI |
| **Backend** | Python 3.12 + FastAPI + Pydantic v2 | Strong schema validation, clean OpenAPI contracts, Python scientific/AI ecosystem |
| **Storage** | Local versioned JSON behind a Repository interface (MVP) → PostgreSQL / Supabase + `pgvector` (Phase 4+) | Zero paid-service friction for MVP, seamless migration path to relational + vector search |
| **AI / RAG** | Provider-agnostic LLM + Embeddings interface with mandatory non-AI fallback (Phase 4+) | Vendor independence, verifiable citations, resilient offline/fallback mode |
| **OCR** | Evaluated against real cosmetic labels before commitment (Phase 6) | Evidence-based engine selection + mandatory user confirmation step |
| **Quality & DevOps** | Pytest, Vitest, ESLint/TypeScript strict checks, GitHub Actions CI, Docker Compose | Reproducible local setup and portfolio-grade engineering discipline |

---

## Repository Structure (Target)

```text
LabelLens/
├── LabelLens_Project_Brief.md      # Original master brief (preserved untouched)
├── LabelLens_Project_Brief.pdf     # Original PDF brief (preserved untouched)
├── README.md                       # Project overview & portfolio entry point
├── AGENTS.md                       # Operating rules & doc map for AI coding agents
├── HANDOVER.md                     # Cross-session / cross-model continuity snapshot
├── .gitignore                      # Git ignore rules for Python, Node, env, OS files
├── docs/                           # Persistent engineering & scientific documentation
│   ├── PROJECT_BRIEF.md
│   ├── PRODUCT_REQUIREMENTS.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── DATA_SOURCE_STRATEGY.md
│   ├── SCIENTIFIC_INTEGRITY.md
│   ├── SECURITY_REQUIREMENTS.md
│   ├── ROADMAP.md
│   ├── DEFINITION_OF_DONE.md
│   ├── DEVELOPMENT_STATUS.md
│   ├── DECISIONS.md
│   └── BUILD_PROMPTS.md            # Phase-by-phase professional build prompts
├── backend/                        # (Phase 1+) FastAPI app, parser, matcher, tests
├── frontend/                       # (Phase 1+) React + Vite + TypeScript + Tailwind app
└── data/                           # (Phase 2+) Versioned curated ingredient knowledge base
```

---

## Local Development Setup

Application scaffolding begins in **Phase 1**. Verified local prerequisites on the development machine:

- **Python:** 3.12+ (with `uv` or `venv`)
- **Node.js:** 20+ (tested locally on v26.8.1; on Windows PowerShell with restricted script policy, use `npm.cmd`)
- **Git:** 2.x (configure `user.name` and `user.email` before first commit)
- **Docker:** Optional for later phases

Exact startup and test commands will be documented here as soon as Phase 1 is verified.

---

## Scientific Integrity & Disclaimer

LabelLens provides **educational ingredient information only**. It is **not** a medical diagnosis tool, a dermatological recommendation engine, a universal toxicity calculator, or a certification of finished-product safety. Always read full product labeling and consult qualified healthcare professionals for medical or allergy advice.

See [docs/SCIENTIFIC_INTEGRITY.md](docs/SCIENTIFIC_INTEGRITY.md) for the complete evidence and provenance policy.
