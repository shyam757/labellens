# Database & Data Model Design

**Version:** 1.0 (Phase 0 Baseline)  
**MVP Storage (Phases 1–3):** Versioned Local JSON Seed Files behind a Python `IngredientRepository` Protocol  
**Target Production Storage (Phase 4+):** PostgreSQL via Supabase (+ `pgvector` extension for semantic evidence retrieval)

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    INGREDIENT ||--o{ CLAIM : "has"
    EVIDENCE_SOURCE ||--o{ CLAIM : "supports"
    INGREDIENT ||--o{ REGULATORY_RECORD : "governed_by"
    EVIDENCE_SOURCE ||--o{ REGULATORY_RECORD : "cites"
    ANALYSIS ||--o{ ANALYSIS_ENTRY : "contains"
    INGREDIENT ||--o{ ANALYSIS_ENTRY : "resolves_to"

    INGREDIENT {
        string id PK
        string canonical_inci
        string_array synonyms
        string cas_number
        string pubchem_cid
        string cosing_ref
        string_array functions
        string plain_summary
        string record_status
        string version
        date last_reviewed_at
    }

    EVIDENCE_SOURCE {
        string id PK
        string title
        string authors_or_org
        string source_type
        string url_or_doi
        date published_date
        date accessed_date
        string license_or_usage_rights
    }

    CLAIM {
        string id PK
        string ingredient_id FK
        string source_id FK
        string claim_category
        string statement
        string supporting_passage
        string exposure_route
        string exposure_context
        string evidence_strength
        string evidence_rationale
        string limitations
        string review_status
        date reviewed_at
    }

    REGULATORY_RECORD {
        string id PK
        string ingredient_id FK
        string source_id FK
        string jurisdiction
        string status
        string applicable_product_type
        string max_concentration
        date effective_date
        date last_checked_date
    }

    ANALYSIS {
        uuid id PK
        uuid user_id
        jsonb product_context
        string kb_version
        timestamp created_at
    }

    ANALYSIS_ENTRY {
        uuid id PK
        uuid analysis_id FK
        int position
        string original_text
        string match_status
        string ingredient_id FK
    }
```

---

## 2. Core Entities & Validation Rules

### 2.1 `Ingredient`
- `id`: Stable slug (e.g., `ing_zinc_oxide`, `ing_glycerin`)
- `canonical_inci`: Official INCI name (e.g., `Zinc Oxide`)
- `synonyms`: Verified aliases only (e.g., `["CI 77947"]` for Zinc Oxide; `["Water", "Eau"]` for Aqua) — **never** typos or fuzzy guesses
- `identifiers`: Optional verified object `{ cas_number, ec_number, pubchem_cid, cosing_id }` (null if unverified; never guessed)
- `functions`: Controlled vocabulary list (e.g., `humectant`, `emulsifier`, `uv_filter`, `preservative`, `solvent`, `antioxidant`, `skin_conditioning`, `emollient`)
- `plain_summary`: Concise, non-sensationalized plain-language explanation of role in cosmetic formulations
- `record_status`: `"draft" | "reviewed" | "needs_update" | "deprecated"` (**Only `"reviewed"` records may be served as verified in production responses.**)
- `version`: Semantic version string (e.g., `"1.0.0"`)
- `last_reviewed_at`: ISO date (`YYYY-MM-DD`)

### 2.2 `EvidenceSource`
- `id`: Stable source ID (e.g., `src_cir_glycerin_2019`, `src_pubchem_753`)
- `title`: Exact document/assessment title
- `authors_or_org`: Organization or authors (e.g., `Cosmetic Ingredient Review (CIR) Expert Panel`, `EU SCCS`, `PubChem / NCBI`)
- `source_type`: `"regulatory_opinion" | "safety_assessment" | "chemical_database" | "peer_reviewed_review" | "primary_study" | "regulatory_database"`
- `url_or_doi`: Verified stable URL or DOI
- `published_date`: ISO date or year (`YYYY` or `YYYY-MM-DD`)
- `accessed_date`: ISO date when verified by curator
- `license_or_usage_rights`: Explicit note on permitted use (e.g., `public_domain_us_gov`, `summary_only_copyrighted`, `cc_by_4_0`)

### 2.3 `Claim` (Claim-Level Provenance Link)
- `id`: Stable claim ID (e.g., `clm_glycerin_humectant_01`)
- `ingredient_id`: Foreign key to `Ingredient.id`
- `source_id`: Foreign key to `EvidenceSource.id` (**Mandatory — schema rejects claims without a valid `source_id`**)
- `claim_category`: `"function" | "benefit" | "hazard" | "exposure_risk_context" | "conflicting_finding" | "uncertainty"`
- `statement`: Single, atomic factual claim written in neutral scientific language
- `supporting_passage`: Short permitted quote or faithful paraphrase + section/page location in the source
- `exposure_route`: `"topical" | "oral" | "inhalation" | "ocular" | "systemic" | "not_applicable"`
- `exposure_context`: Structured applicability (e.g., `leave-on and rinse-off cosmetics; concentration-dependent`)
- `evidence_strength`: `"strong" | "moderate" | "limited" | "insufficient" | "not_applicable"` (use `not_applicable` for pure chemical identity/function entries where appropriate, never unreviewed ratings)
- `evidence_rationale`: Short explanation of *why* this strength rating was assigned
- `limitations`: Explicit limits (e.g., `"Does not establish safety for aerosol/spray inhalation exposure"`, `"Concentration in user's product is unknown"`)
- `review_status`: `"draft" | "reviewed"`

### 2.4 `RegulatoryRecord` (Phase 8)

The versioned catalog in `data/curated/regulatory.json` serves both the JSON and PostgreSQL ingredient repositories. Each record contains:

- A stable `rule_id` within a `jurisdiction` (`"EU" | "US" | "IN"`) and one `ingredient_id` or exact printed regulatory name.
- Structured scope via `categories`, optional `forms` and optional `leave_on`, plus published use conditions.
- An official HTTPS source URL, document title and reference to the cited provision.
- `effective_date` for the rule or its cited version, `last_checked_date` and an optional exclusive `expires_on`.
- Optional `max_concentration_pct` and its `concentration_basis`. The percentage describes the stated regulatory use.

`POST /api/regulatory` accepts a jurisdiction and the original `AnalyzeRequest`, with an optional knowledge-base version to detect changed ingredient references. It returns the catalog version, lookup date, market framework when current, and each label entry with applicable reviewed rules or a reason the entry is unverified. It selects the latest effective revision and withholds its values if the revision has expired, was last checked over 180 days ago, has a future review date, or falls outside the selected scope. Add a new revision for a legal change. Update the review date only after checking the primary source, bump the catalog version, and restart the API to reload the catalog.

### 2.5 Future User & Analysis Tables (Phase 7)
- `users`: Managed by Supabase Auth (opt-in only; core analysis works anonymously)
- `user_preferences`: `user_id` (RLS owner), voluntary `avoid_ingredient_ids`, optional sensitivity notes (encrypted/minimized, explicit consent timestamp, hard-delete endpoint)
- `saved_analyses`: `user_id` (RLS owner), saved input, snapshot of `kb_version`, results summary, export/delete support

---

## 3. Repository Abstraction & Migration Strategy

In Phases 1–3, the backend reads curated records from `data/curated/*.json` through a strict Python `Protocol` (`IngredientRepository`).
- **Startup Integrity Validation:** At server startup and in Pytest CI, Pydantic validates all JSON files and asserts referential integrity (every `claim.source_id` exists in `sources.json`, every `claim.ingredient_id` exists in `ingredients.json`, and no `"draft"` records leak into verified responses).
- **Phase 4+ Migration:** Implementing `PostgresIngredientRepository` behind the exact same Protocol allows seamless transition to Supabase PostgreSQL + `pgvector` embeddings (stored in an `evidence_chunks` table with `vector(1536)` or model-matched dimensions) without rewriting business logic or API routes.
- **Row-Level Security (Phase 7):** When user accounts are added, PostgreSQL RLS enforces `auth.uid() = user_id` on all user-owned tables with least-privilege database roles.
