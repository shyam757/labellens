# LabelLens
**Know what's inside.**

Master product brief and development handover | 4 December 2026 | v1.0

## 01 / Product vision and scope

LabelLens is an evidence-first, AI-powered ingredient intelligence platform that helps consumers understand what is inside everyday products, why each ingredient is present, and what reliable evidence says about its use and potential concerns. The initial product is a responsive web application for sunscreen, skincare and cosmetics. It is not a medical diagnosis tool, a universal toxicity calculator, or a certification of finished-product safety.

### The problem
Consumers often encounter unfamiliar ingredient names on packaging. Searching every name individually is time-consuming, and online information can be inconsistent, sensationalised, or missing important context such as concentration, route of exposure and formulation. A chemical hazard finding can easily be misinterpreted as proof that a cosmetic product is harmful.

### The proposed solution
Users paste an ingredient list or, later, upload a label photo. LabelLens identifies ingredients, explains their function in plain language, retrieves relevant scientific and regulatory evidence, and displays contextual safety information with traceable references and limitations. Users can explore the evidence instead of relying on an unexplained good/bad label.

### Who it is for
- General consumers and skincare enthusiasts who want understandable ingredient information.
- People who want to identify ingredients they already know they prefer to avoid.
- Future audiences: researchers, cosmetic professionals and businesses that need structured ingredient intelligence.

### Scope and current status
- Initial MVP: pasted ingredient lists, sunscreen/skincare context, responsive results, and approximately 50 curated cosmetic ingredient records. Begin with 10 verified records to validate the full workflow.
- Later: OCR, AI-assisted explanations, optional preferences, comparisons, saved reports and jurisdiction-aware regulatory information.
- Out of scope initially: food, supplements, household chemicals, medical diagnosis, treatment recommendations, and finished-product safety certification.
- Development status: product direction, stack and roadmap have been discussed. Existing implementation, repository, tests and documentation have not been verified. The coding agent must inspect the actual workspace before determining the starting phase.

## 02 / User experience and product workflow

### Main user journey
1. Select product context: sunscreen or skincare; optionally specify leave-on/rinse-off, product form and known concentration when available.
2. Paste the ingredient list. In a later phase, upload a packaging photograph and review the OCR-extracted text before continuing.
3. Parse the list, normalise ingredient names, preserve original text, resolve known synonyms and identify duplicates without silently dropping uncertain entries.
4. Match ingredients against the curated knowledge base. Distinguish exact matches, recognised synonyms, ambiguous candidates and unknown names. Ask users to confirm ambiguous matches.
5. Retrieve relevant evidence based on ingredient identity, product category, route of exposure and other supplied context.
6. Present structured ingredient cards and an overall coverage summary. Later, a grounded AI layer can explain the retrieved information and answer follow-up questions.

### What an ingredient result should show
- Original label text, canonical INCI name (where applicable), match status and common synonyms.
- Ingredient function and purpose in a formulation; a plain-language explanation.
- Documented benefits or concerns, only where supported by relevant evidence.
- Hazard information, exposure-specific risk considerations and evidence strength as distinct fields.
- Missing information, applicability limits, contradictory findings and uncertainty.
- Source title, author or organisation, publication/assessment date, stable identifier or URL, and a claim-linked reference.

### Illustrative example (not a completed safety analysis)
A user pastes `Glycerin, Polysorbate 80, Zinc Oxide, ExampleUnknown` for a sunscreen. Glycerin may be described as a humectant, Polysorbate 80 as an emulsifier, and Zinc Oxide as a UV filter. These are illustrative common functions, not a verified product assessment. The unknown entry must remain visible as unmatched. The actual app must attach verified sources to factual claims and must not infer concentration, SPF, safety or individual suitability from the list.

### Interface direction
Use a professional, calm, mobile-first design: clear input, expandable ingredient cards, evidence/source drawers, search and filter controls, and accessible typography. Avoid fear-based imagery and red/green universal safety badges. Include meaningful empty, loading, error and partial-result states. Do not display invented data as real results.

## 03 / Feature specification

### Core MVP (must work before advanced AI)
- Responsive home and analysis pages; sunscreen/skincare selection and pasted-list input.
- Deterministic parser and ingredient matching engine, including synonyms and unknown entries.
- Curated starter knowledge base with about 50 verified common cosmetic ingredients; first vertical slice uses 10.
- Evidence-linked ingredient cards explaining identity, functions, relevant topical-use information and limitations.
- Coverage summary: recognised, ambiguous and unknown entries. No aggregate product safety rating.
- API validation, graceful errors, repeatable tests and local startup documentation.

### AI and scientific intelligence
Retrieval-augmented generation (RAG) should retrieve approved evidence from the knowledge base before the LLM generates an explanation. The model may summarise and simplify retrieved evidence but must not generate unsupported health claims. It must cite only sources returned by retrieval, and the backend should validate source identifiers and claim support. When retrieval fails, return curated facts or an insufficient-evidence response rather than guessing.

### OCR and image upload
Support common image formats with size/type validation. Preprocess images as necessary, extract candidate text, preserve the original transcription, and present an editable confirmation screen. Highlight low-confidence names. Do not run final analysis until the user confirms the extracted list. Apply upload privacy and retention limits.

### Optional later modules
- Ingredient explorer: search by canonical name, synonym or function, and inspect cited evidence.
- AI assistant: source-grounded follow-up questions about ingredients and formulations.
- Preferences: voluntary ingredient avoidance, known sensitivities or allergies; no diagnosis or prediction of individual reactions. Treat health-related preferences as sensitive data.
- Product comparison: compare known ingredients, shared functions, evidence coverage and user-selected avoidance matches. Do not declare a universally safer winner.
- Product library: opt-in accounts, saved analyses, bookmarks, history, export and deletion controls.
- Regulatory intelligence: versioned restrictions, concentration limits, permitted uses and applicable jurisdiction (e.g. India, EU, US), with official references and effective dates. Report unknown status if not verified.

## 04 / Scientific integrity and evidence policy

### Non-negotiable rules
- Hazard is a substance's potential to cause harm under specified conditions. Risk concerns the likelihood and severity of harm under actual exposure conditions. Never treat them as interchangeable.
- Distinguish topical, oral and inhalation exposure. Dietary studies do not automatically establish topical cosmetic risks.
- Concentration, duration, frequency, formulation, product form and population can affect applicability. Do not infer missing values from ingredient order.
- Evidence strength is not risk severity. Assess source quality, relevance, consistency and limitations independently from the reported concern.
- Do not invent citations, papers, DOI numbers, quotes, regulatory limits, health outcomes or scientific conclusions.
- Never claim that a product is safe or unsafe solely from its ingredient list. Do not invent toxicity scores, disease predictions or individual risk probabilities.
- No diagnosis, treatment recommendations or guarantees of allergy prevention. Provide educational information, not personalised medical advice.
- Separate scientific assessments, regulatory requirements and user preferences. Regulatory permission is not proof of universal safety.
- If evidence is absent, outdated, conflicting or inapplicable, state that explicitly. Absence of evidence is not evidence of absence.

### Evidence handling
Maintain claim-level provenance: source ID, relevant passage or permitted summary, assessment date, route of exposure, context, limitations and reviewer status. A source existing is not enough; it must support the specific claim. Use a documented evidence rubric, for example strong/moderate/limited/insufficient, and explain why an assessment was assigned. Do not assign ratings where evidence has not been reviewed. Treat automatically imported records as drafts until validated.

### Candidate sources (not a pre-verified dataset)
- PubChem (https://pubchem.ncbi.nlm.nih.gov/): chemical identities and properties.
- PubMed (https://pubmed.ncbi.nlm.nih.gov/): literature discovery; study quality must be assessed.
- Cosmetic Ingredient Review (https://www.cir-safety.org/): cosmetic ingredient assessments.
- EU CosIng (https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosing_en): ingredient functions and regulatory context.
- SCCS (https://health.ec.europa.eu/): consumer safety scientific opinions.
- FDA (https://www.fda.gov/cosmetics), ECHA (https://echa.europa.eu/), CDSCO (https://cdsco.gov.in/): relevant official regulatory information within their respective scope.

Verify exact documents, currency, jurisdiction, access terms and licensing before ingestion. These links are starting points, not citations for individual safety conclusions.

## 05 / Technical architecture and data model

### Planned stack
- Frontend: React, Vite, TypeScript and Tailwind CSS.
- Backend: Python, FastAPI and Pydantic validation; modular REST API.
- Storage: PostgreSQL through Supabase; initial local JSON seed repository is acceptable behind an interface for the first vertical slice.
- Retrieval: metadata filtering, keyword/identity matching, then pgvector semantic retrieval when needed.
- AI: provider-agnostic LLM and embeddings interface, with a non-AI fallback. Select models later based on accuracy, privacy, latency and cost.
- OCR: choose an engine after testing actual ingredient labels. Authentication: optional Supabase Auth in the relevant phase.
- Engineering: Git/GitHub, Pytest, frontend tests, Docker and repeatable setup. Avoid paid services without approval.

### Logical processing pipeline
Browser input -> FastAPI validation -> parser/normaliser -> deterministic ingredient resolver -> curated records and evidence retrieval -> contextual assessment -> optional grounded LLM explanation -> citation validation -> structured API response -> UI.

Image path (later): upload -> validated temporary image -> OCR -> editable confirmation -> same analysis pipeline. Keep product input and external evidence as untrusted data; never execute instructions embedded in them.

### Proposed data entities
- Ingredient: stable ID, canonical name, aliases, identifiers (where verified), functions, record status and version.
- Evidence source: stable ID, title, publisher/authors, URL/DOI, date, source type, access date and usage rights.
- Claim/evidence link: ingredient ID, claim, source ID, supporting passage/location, route, exposure context, evidence strength, limitations and review state.
- Regulatory record: ingredient ID, jurisdiction, rule/status, applicable product form/use, limits and units when verified, effective date, source and last checked date.
- Analysis: input entries, resolved records, product context, unknowns, evidence versions and timestamp. User identity is optional for core analysis.
- Product/preferences (later): saved products, user-owned avoidance preferences, comparison and history records.

### Initial API contract (proposed)
`GET /health` returns service status. `POST /api/analyze` accepts ingredient text and product context and returns per-entry match status, canonical ingredient when known, functions, evidence-linked claims, uncertainty and coverage counts. Define typed request/response schemas and errors. Additional search, OCR and saved-report routes are introduced only when their phases are approved.

## 06 / Development roadmap and milestone gates

Deliver one working phase at a time. Inspect existing code and verify progress before selecting the next phase. Acceptance criteria are minimum gates, not claims of existing implementation.

### Phase 0 - Initialization and architecture
Audit workspace, Git, dependencies, tests and docs. Write project requirements, architecture, data strategy, scientific integrity rules and handover. Gate: coherent plan, actual status report, no unnecessary implementation or overwritten work.

### Phase 1 - Application foundation
Scaffold or repair frontend/backend, responsive UI and health endpoint. Gate: both start locally, frontend communicates with backend, setup documented, build passes.

### Phase 2 - Curated ingredient knowledge base
Define versioned records and review process. Verify 10 representative ingredients first, then expand towards 50 for the full pasted-list MVP. Gate: schema validation, traceable sources, no unsupported claims or unreviewed records presented as verified.

### Phase 3 - Ingredient identification and analysis
Implement parsing, exact/synonym matching, ambiguity handling, results UI and source references. Gate: complete pasted-list workflow, known/unknown/duplicate/empty input tests; approximately 50 curated records for full Phase 1-3 MVP release.

### Phase 4 - AI and RAG integration
Ingest permitted evidence, implement retrieval, optional embeddings/pgvector and model abstraction. Gate: grounded explanations with valid claim-linked references, refusal/abstention for unsupported requests, non-AI fallback and retrieval tests.

### Phase 5 - Context-aware assessment
Refine scientific assessment using exposure context and evidence strength. Gate: route separation, unknown concentration, conflicting evidence and no fabricated risk scores tested. Basic safeguards already apply to earlier phases.

### Phase 6 - OCR and image scanning
Image validation, extraction, correction and confirmation. Gate: representative label tests and confirmation before analysis; uploaded files handled safely.

### Phase 7 - Personalisation and comparison
Optional preferences, saved reports and side-by-side comparison. Gate: consent, access isolation, deletion and transparent comparison without unsafe medical recommendations.

### Phase 8 - Regulatory intelligence
Versioned, jurisdiction-specific records and source dates. Gate: verified restrictions, appropriate product applicability, explicit unknown/outdated status.

### Phase 9 - UI/UX refinement; Phase 10 - Audit; Phase 11 - Deployment
Improve accessibility, responsiveness and performance; audit scientific claims, security and reliability; deploy a reproducible application with README, architecture, tests and demo. Gate: documented startup/deployment, passing checks, known limitations and honest portfolio presentation.

## 07 / Immediate build target and quality gates

### First practical milestone
Build the smallest reliable end-to-end skincare lookup. This is the priority over broad feature expansion. If the project is empty, complete Phase 0 first. If working code already exists, preserve it and use the audit to determine which milestone is actually next.

### Suggested initial tasks
1. Inspect the repository and document what is completed, partial, planned or unverified. Resolve missing setup instructions.
2. Verify React + FastAPI startup and connect a simple responsive ingredient-list form to the backend.
3. Define the ingredient schema and curate 10 candidate records with actual source verification. Candidate names: Aqua, Glycerin, Niacinamide, Polysorbate 80, Phenoxyethanol, Tocopherol, Zinc Oxide, Titanium Dioxide, Sodium Hyaluronate and Dimethicone. Do not invent safety information to fill records.
4. Implement deterministic parsing/matching and result cards with citations and limitations. Expand toward 50 ingredients once the end-to-end path works.
5. Run tests, update documentation and record a clean Git checkpoint with actual results.

### Acceptance tests
- A known canonical name and a verified synonym resolve to the same record; spelling suggestions are not silently accepted.
- Unknown and ambiguous ingredients are visible, and no safety conclusion is generated for them without evidence.
- Comma/newline-separated input, whitespace, duplicates, empty input and oversized requests are handled appropriately. Avoid naive splitting inside meaningful ingredient names or parenthetical qualifiers.
- Every factual scientific claim in a displayed result maps to an appropriate reviewed source. Unsupported information is marked unavailable.
- Oral evidence is not presented as topical evidence, and missing concentrations do not yield definitive product risk assessments.
- Frontend works on desktop and mobile; loading, failures and partial results are understandable.
- Backend tests and frontend build checks pass; report exact commands and results, including any failures.

### Security, privacy and reliability
Validate inputs and upload types/sizes; rate-limit expensive operations; restrict CORS appropriately; store secrets in environment variables and provide a safe .env.example. Never commit credentials or user data. Treat retrieved documents as untrusted and prevent prompt injection. Minimise image and preference retention, enforce user ownership for saved records, and avoid logging sensitive content. Use least-privilege database policies when authentication is introduced. Keep the deterministic lookup functional when external AI services are unavailable.

## 08 / Agent handover and operating instructions

### Persistent project context
Use this brief as the product specification, not as proof that the code exists. Keep project documents in the repository and update them as implementation changes. At minimum maintain README.md, AGENTS.md, PROJECT_BRIEF.md, PRODUCT_REQUIREMENTS.md, ARCHITECTURE.md, DATABASE_DESIGN.md, DATA_SOURCE_STRATEGY.md, SCIENTIFIC_INTEGRITY.md, SECURITY_REQUIREMENTS.md, ROADMAP.md, DEFINITION_OF_DONE.md, DEVELOPMENT_STATUS.md, DECISIONS.md and HANDOVER.md. Consolidation is acceptable if the information remains complete and easy for future agents to locate.

### Coding-agent working agreement
- Act as a senior full-stack engineer and scientific-data systems architect helping a beginner developer.
- Inspect before editing. Preserve working code, user changes and data; never reset or overwrite unrelated work.
- Work only on the next approved phase. Prefer the smallest reliable implementation over speculative infrastructure.
- Explain key choices, commands and setup in beginner-friendly terms. Introduce dependencies only when needed; prefer free/low-cost development options.
- Test the actual workflow and report observed results. Never claim that features, citations or deployment have been verified unless they have.
- Keep Git checkpoints and persistent documentation. Ask before destructive operations, paid services or publishing private data.
- At each phase end, report completed work, changed files, commands/tests and their results, blockers, decisions, acceptance criteria and the recommended next prompt. Stop for review.

### Product positioning and future direction
LabelLens is intended to differentiate through transparent evidence provenance, context-aware explanations and explicit uncertainty rather than opaque universal safety scores. Existing ingredient tools already address parts of this market; differentiation and business demand require validation. Potential later opportunities include premium consumer tools, professional research subscriptions and ingredient-data APIs. Expansion into food, supplements or household chemicals requires separate evidence, exposure and regulatory models. Do not expand before the skincare MVP is reliable.

### First message to Antigravity
Read this entire project brief and treat it as the master product context for LabelLens. Inspect the current workspace, Git status, existing documentation, dependencies, tests and implementation before changing anything. Identify the actual development phase and preserve working code. Create or update persistent project context and propose the next phase with acceptance criteria. Do not assume the software already exists. Do not start later phases, paid services or broad implementation without my approval. Follow the scientific integrity and safety requirements in this brief throughout development. If the project is new, begin with Phase 0 only, report the results and stop so I can continue with the next prompt.
