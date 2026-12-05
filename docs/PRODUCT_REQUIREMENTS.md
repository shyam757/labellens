# Product Requirements Document (PRD)

**Product:** LabelLens — *Know what's inside.*  
**Version:** 1.0 (Phase 0 Baseline)  
**Target Domain (MVP):** Sunscreen, Skincare, and Cosmetics

---

## 1. Problem Statement

Consumers trying to understand cosmetic ingredient lists face three systemic failures in existing tools:
1. **Sensationalized Scoring:** Apps reduce complex toxicology to single red/yellow/green scores (e.g., "2/10 Hazardous"), confusing intrinsic chemical hazard with real-world topical cosmetic exposure.
2. **Missing Provenance:** Static dictionaries list generic claims or outdated comedogenicity numbers without tying individual statements to verifiable scientific assessments, dates, or evidence quality.
3. **Unreliable AI & Fragile Parsing:** Generic AI chatbots hallucinate citations and safety conclusions; naive label parsers break complex INCI names or silently hide unrecognized entries.

---

## 2. How LabelLens Differentiates From Existing Tools

| Dimension | Typical Existing Tools (Yuka, EWG, INCIDecoder, CosDNA, Generic AI) | LabelLens Differentiator |
| :--- | :--- | :--- |
| **Overall Output** | Single opaque "Safe / Bad / 1–10" score | **Zero aggregate safety score.** Transparent **Coverage & Evidence Summary** (Exact / Synonym / Ambiguous / Unknown) |
| **Scientific Rigor** | Conflates hazard with risk; cites oral rodent studies as topical risk | **Four distinct, separate dimensions:** (1) Intrinsic Hazard, (2) Exposure-Specific Risk Context, (3) Evidence Strength Rubric, (4) Regulatory Status |
| **Citations** | Unlinked bibliography or hallucinated LLM references | **Claim-Level Provenance:** Every factual claim binds to a verified Source ID, passage/summary, route, date, and limitations |
| **Handling Uncertainty** | Invents defaults or hides unknown ingredients | **Explicit Uncertainty Panel:** Highlights missing concentration, formulation unknowns, conflicting findings, and unmatched names |
| **Parsing Quality** | Naive comma splitting; silent fuzzy auto-correction | **INCI-Aware Parser:** Preserves parentheticals/slashes/chemical commas, tracks duplicates, and asks users to confirm ambiguous matches |
| **AI Reliability (Phase 4+)** | Unconstrained generation | **Deterministic-First + Citation-Verified RAG:** Backend rejects any LLM reference not present in retrieved sources; works offline without AI |
| **Visual Language** | Alarmist red skulls / green checkmarks | **Calm Editorial Clinical UI:** Deep teal + neutral slate palette, expandable cards, slide-over Evidence Drawer |

---

## 3. Target Users

1. **Primary (MVP):** Everyday consumers and skincare enthusiasts who want calm, trustworthy, source-backed ingredient explanations.
2. **Secondary (Phase 7):** Users who already know specific ingredients they voluntarily prefer to avoid (e.g., fragrance allergens, essential oils).
3. **Future (Post-MVP):** Cosmetic formulators, researchers, and businesses needing structured provenance-tracked ingredient intelligence.

---

## 4. Core User Journey (MVP — Phases 1–3)

1. **Select Product Context:** Choose `sunscreen` or `skincare`; optionally specify `leave_on` vs. `rinse_off`, product form (e.g., cream, gel, spray, serum), and known concentration if explicitly stated on the packaging.
2. **Input Ingredient List:** Paste a raw ingredient list (comma-, semicolon-, or newline-separated). *(Phase 6 adds photo upload → OCR → mandatory editable confirmation before analysis.)*
3. **Parse & Normalize:** Clean whitespace, preserve original label text verbatim, split safely without breaking INCI names or parenthetical qualifiers, detect duplicates, and never drop unknown entries.
4. **Match Against Knowledge Base:** Classify every entry strictly as:
   - `exact_match` (matches canonical INCI name)
   - `synonym_match` (matches a verified synonym/alias)
   - `ambiguous` (multiple plausible candidates or close spelling candidate — **never silently auto-accepted**; user must confirm)
   - `unknown` (no verified record exists — displayed visibly with zero invented safety claims)
5. **Inspect Results:**
   - **Coverage Summary Banner:** Counts of total, exact, synonym, ambiguous, unknown, and duplicate entries + an explicit *"What a list alone cannot tell you"* note.
   - **Expandable Ingredient Cards:** Original text, canonical INCI name, match status, synonyms, functions, plain-language explanation, separated Hazard / Exposure Context / Evidence Strength fields, limitations, and inline citation chips.
   - **Evidence Drawer:** Click any citation chip to inspect source title, publisher/authors, publication/assessment date, stable URL/DOI, supporting passage/summary, exposure route, review status, and applicability limits.
   - **Search & Filter Controls:** Filter by match status, function, or search within analyzed ingredients.

---

## 5. Scope Boundaries

### In Scope for MVP (Phases 1–3)
- Responsive desktop & mobile web UI (Home / Analyze workflow)
- Context selector (`sunscreen` / `skincare`, optional exposure metadata)
- INCI-aware deterministic parser & matcher (exact, synonym, ambiguous, unknown, duplicate handling)
- Curated knowledge base: **10 verified ingredients** for first vertical slice, expanding to **~50 verified ingredients** for full MVP
- Claim-linked citations, limitations, and coverage summary
- Full input validation, graceful error/loading/empty states, automated tests, and local startup docs

### Deferred to Later Phases (Do Not Build Prematurely)
- Phase 4: RAG, embeddings/`pgvector`, provider-agnostic grounded LLM explanations + citation validator
- Phase 5: Advanced context-aware exposure assessment & conflicting-evidence synthesis
- Phase 6: Image upload, OCR benchmarking, low-confidence highlighting, editable confirmation screen
- Phase 7: Optional accounts (Supabase Auth), sensitive avoidance preferences, saved reports, product comparison (without declaring a "safer winner")
- Phase 8: Versioned jurisdiction-aware regulatory records (EU, US, India/CDSCO)

### Permanently Out of Scope (Unless Separately Architected Later)
- Medical diagnosis, treatment recommendations, allergy prediction/prevention guarantees
- Aggregate finished-product safety ratings, toxicity scores, or SPF inference
- Food, dietary supplements, or household chemicals (until skincare MVP is proven and separate exposure/regulatory models exist)
