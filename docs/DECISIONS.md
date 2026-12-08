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

## ADR-007: Explicit `ambiguous_aliases` Registry Alongside Exact Synonyms
- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Informal cosmetic copy often uses umbrella names such as `"Vitamin E"` (which may refer to pure `Tocopherol`, `Tocopheryl Acetate`, or `Tocotrienols`) or `"Hyaluronic Acid"` (which is a distinct INCI substance from its sodium salt `Sodium Hyaluronate`). Mapping umbrella names silently into `Ingredient.synonyms` would violate scientific accuracy.
- **Decision:** Keep `Ingredient.synonyms` strictly for unambiguous 1-to-1 aliases (e.g., `CI 77947` → `Zinc Oxide`, `Nicotinamide` → `Niacinamide`) enforced by a zero-collision validator, and store shared/umbrella names in `data/curated/ambiguous_aliases.json` (`AmbiguousAliasEntry`) with candidate IDs, other plausible INCI names, and a user-facing clarification note.
- **Consequences:** Enables Phase 3's resolver to deterministically prompt users to confirm ambiguous matches without ever guessing.

## ADR-008: Linear-Time (`O(n)`) Character-Scanner Parser & Non-Silent Typo Disambiguation
- **Date:** 2026-12-05
- **Status:** Accepted
- **Context:** Complex regexes for splitting INCI lists risk catastrophic backtracking (ReDoS) on malformed user payloads or break chemical locant commas (`1,2-Hexanediol`, `1,2,3-Propanetriol`) and parentheticals (`Water (Aqua, Eau)`, `CI 77891 (Titanium Dioxide)`). Meanwhile, fuzzy string matching in consumer tools often silently rewrites user input to the wrong chemical.
- **Decision:** Implement `parse_ingredient_list` as a single-pass `O(n)` character scanner aware of parentheses/brackets and IUPAC locant commas, and configure `IngredientResolver` so `SequenceMatcher` candidates (`>= 0.84` similarity) never auto-resolve—instead returning `match_status="ambiguous"` until explicitly confirmed via `confirmed_resolutions`.
- **Consequences:** Guaranteed `< 100ms` worst-case parsing on 10,000-char adversarial strings, accurate handling of real cosmetic labels, and zero silent misidentification.

## ADR-009: Multi-Modal Input (Type/Paste, Local RapidOCR Photo/Camera, and Web Speech Voice) With Mandatory Confirmation Gates
- **Date:** 2026-12-05
- **Status:** Accepted (User-approved pull-forward of Phase 6 OCR + Voice input into MVP)
- **Context:** The user requested all three input modalities — manual typing/pasting, taking/uploading a label photo, and speaking ingredients by voice — without introducing paid APIs or sacrificing scientific/security safeguards.
- **Decision:**
  1. **Photo/Camera OCR:** Use `rapidocr-onnxruntime` + `Pillow` locally on CPU (`POST /api/ocr/extract`) with strict magic-byte checks (JPEG/PNG/WebP), a 5 MB upload cap, a 16 MP decompression-bomb guard, in-memory EXIF stripping, zero disk persistence, and low-confidence (`< 0.85`) token highlighting. Support both live browser camera capture (`getUserMedia`) and file upload.
  2. **Voice Dictation:** Use the browser's built-in Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) with spoken-delimiter normalization (`"comma"`, `"next"`, `"semicolon"` → `, `) and a clear browser-support fallback.
  3. **Mandatory Confirmation Gate:** Neither Photo OCR nor Voice Dictation runs `POST /api/analyze` automatically; both require the user to review and confirm an editable candidate ingredient list first.
  4. **Input accuracy follow-up:** Prefer HD camera streams and use a 1280 px OCR detector with one bounded contrast retry when extraction returns no candidate text. Keep vertical ingredient rows and allow separate ingredient sections. Let users select the recognition locale and choose available browser alternatives; wait for the final result after Stop before enabling confirmation. Match spelling or missing-word suggestions only after explicit confirmation.
  5. **OCR quality and section filtering:** Retry partial or uncertain OCR reads once with local contrast correction, shadow reduction, and sharpening. Keep the original read when the retry does not improve it. Use section headings, list separators, or literal reviewed ingredient names as anchors for editable ingredient text. Keep the original wording and printed amounts from the selected pass in the raw transcription.
- **Consequences:** Delivers a standout 3-mode UX completely free of external API costs while upholding privacy, OWASP upload safety, and scientific accuracy.

## ADR-010: Editorial Skincare Theme

- **Date:** 2026-12-05
- **Status:** Accepted for the user-requested visual refresh.
- **Decision:** Use ivory surfaces, plum actions, and lilac secondary panels. Put the analyzer directly after a short photographic introduction. Apply shared palette tokens across input modes, results, and citations. Preserve ambiguity and coverage cues as distinct from safety judgments.
- **Asset:** `frontend/src/assets/labellens-skincare.webp`, generated with the built-in ImageGen tool. The prompt called for a photorealistic, wide, three-quarter overhead studio still life with an unbranded matte ivory sunscreen tube, a frosted lavender dropper bottle, and a clear laboratory dish with a moisturizer sample, on a pale lavender surface with directional afternoon light, soft shadows, and no text or branding.

## ADR-011 Grounded explanations from validated claim selections

Accepted on 2026-12-05. The optional local model selects from reviewed claims that apply to the submitted label. Only the server renders text, sources, studied use and limitations from the selected records. This makes scientific attribution verifiable even when the model returns misleading prose or pairs a real source with the wrong claim. The default is deterministic. Follow-ups are limited to ingredient function and applicable evidence.

JSON remains the zero-configuration repository. The PostgreSQL adapter uses transactionally published curated records, request-scoped read snapshots and pgvector over locally computed lexical vectors. Both adapters apply ingredient and evidence eligibility constraints before ranking. A source can be audited against the same analysis snapshot in the UI. [Setup and API](GROUNDED_EXPLANATIONS.md)

## ADR-012 Shared context assessment for reviewed claims

Accepted on 2026-12-05. One deterministic assessor reads the curated exposure route and recognizes explicit scope in the reviewed context text, including rinse-off or leave-on use, sunscreen use, non-spray forms, and in vitro study conditions. Evidence with a mismatch remains visible with its source and reason. Eligible findings feed the grounded summary. General evidence keeps its original conditions and limitations.

User-entered percentages attach to resolved ingredient names and synonyms. Conflicting entered values leave the concentration unknown. Percentages remain user-supplied context and do not trigger conclusions about product safety or regulatory compliance. This phase uses the existing evidence library.

## ADR-013 Local microphone transcription

Accepted on 2026-12-05. The browser requests raw microphone audio where supported to preserve quiet opening syllables. It converts the recording to 16 kHz mono PCM WAV. The backend rejects other formats and reads at most 32 seconds of audio, including the browser's final frame. It removes DC offset, raises quiet levels with bounded gain and runs a local English Whisper model on the CPU. Speech detection, ingredient hints and word probabilities aid transcription and review. The hints influence recognition, so the editable draft and explicit confirmation remain part of the workflow.

This supersedes the voice recognizer in ADR-009. Audio stays in memory and the model uses local weights during requests. A transport error allows the user to retry the same clip. [Faster Whisper](https://github.com/SYSTRAN/faster-whisper)

## ADR-014 Optional Supabase workspace and guest comparison

Accepted on 2026-12-06. The comparison uses the existing analysis API for each label, then matches canonical ingredient IDs and summarizes evidence in the browser. Account preferences affect flags on confirmed matches. The app stores only ingredient IDs for preferences, with a consent version and timestamp. Saved reports hold an explicit label, analyzed request, coverage and knowledge base version. Supabase Auth provides account identity. PostgreSQL row policies limit the authenticated role to its own rows, with scoped grants and functions that run under the caller’s permissions. [Workspace setup and verification](PERSONAL_WORKSPACE.md)

## ADR-015 Versioned market references from official sources

Accepted on 2026-12-06. A dedicated JSON catalog supplies regulatory references to both ingredient repository configurations. The API reruns the submitted analysis to resolve ingredient identities, then checks market, effective dates, review age and product context. A review expires after 180 days as a catalog maintenance rule. Expired or outdated revisions are withheld, including when an earlier revision exists. A separate exact printed-name lookup supports published provisions for ingredients outside the scientific catalog, with no fuzzy matching or override of a user-selected ambiguity. The UI presents published limits and use conditions as references. Compliance depends on the finished product and applicable provisions. [Catalog and API](DATABASE_DESIGN.md#24-regulatoryrecord-phase-8)

## ADR-016 Same-origin API for phone previews

Accepted on 2026-12-06. The frontend defaults to relative API URLs. Vite forwards API and health requests to the local backend so a phone can use a single LAN address. Hosted builds can route those paths on the same HTTPS origin or explicitly configure an API origin. The phone’s browser requires a secure context for live camera and microphone access. [Local and hosted setup](../README.md#2-start-the-frontend-web-app-httplocalhost5173)

## ADR-017 Bound API bodies before parsing

Accepted on 2026-12-06. JSON analysis requests have a 1 MiB transport cap alongside the existing schema limits. OCR multipart envelopes are capped at the 5 MiB file limit plus 64 KiB for framing. The middleware checks the declared length and enforces actual received bytes. Oversized requests get a structured 413 response. Voice keeps its existing streaming WAV cap. Production API responses get a restrictive content security policy. Local API documentation remains available in development.

The patched test toolchain uses pytest 9 and Vitest 5. Vitest’s Node support sets the documented development runtime requirements.

## ADR-018 Local container stack and hosted demo template

Accepted on 2026-12-06. The local stack serves a static Vite build through Nginx and proxies API requests to a private FastAPI container. Only the frontend port is bound to loopback. Both containers run as unprivileged users. Base images are pinned by digest, application dependencies use their lockfiles, and the backend reads the bundled knowledge base by default. A named volume can hold local voice-model weights between runs.

The optional Render Blueprint uses a Docker API and a static frontend with explicitly supplied origins. Automatic deploys are disabled. GitHub Actions checks the two codebases and the container stack without a publishing step. [Release setup](RELEASE.md)

## ADR-019 Live label scanning via bounded still frames

Accepted on 2026-12-06. Live scanning requests the device camera and samples up to five still frames from the visible guide. The browser sends one cropped frame at a time to the existing OCR endpoint and keeps the best reading for explicit review. The camera tracks stop after sampling, cancellation, or leaving the input mode. Photo upload and single-frame camera capture use the same confirmation step. Crop selection happens in the browser. The API preserves OCR spelling and offers matching names as editable suggestions. Printed grades and botanical identities still go through the normal resolution rules.

The capture quality follow-up uses a best-of-three sharpness comparison for each live attempt. It prefers native stills when supported and uses the video stream as fallback. The server bundles a checksum-verified English PP-OCRv5 recognizer and keeps up to 3,200 pixels on the longest image edge. The model loads locally and the camera shares the existing bounded upload and review pipeline. [Benchmark and verification](DEVELOPMENT_STATUS.md#ocr-capture-quality-follow-up)

Close-up mode lets users photograph focused sections and append their readings in label order. It uses the existing bounded scan pipeline, and the camera light is optional on hardware that exposes the setting. [Verification](DEVELOPMENT_STATUS.md#product-lookup-and-capture-follow-up)

## ADR-020 Market-specific published product formulas

Accepted on 2026-12-06. Find Product resolves selected formula records in the browser from product name and variant terms. Each record identifies its market and links to the page that supplied the ingredient list. The user chooses a candidate and reviews its list before running the existing analysis. Formula lookup and scientific evidence use separate versioned sources. Opt-in voice model provisioning downloads weights before local transcription. The browser retains the clip for an explicit retry while weights are being prepared. [Verification](DEVELOPMENT_STATUS.md#product-lookup-and-capture-follow-up)

The catalog expansion stores source-linked declarations in market-specific JSON files. Lookup ranks normalized brand and product terms and checks explicit country, tint, SPF, PA, and supported form information. Product sticks use the same analysis API with a dedicated form. [Verification](DEVELOPMENT_STATUS.md#sunscreen-catalog-and-branding-follow-up)

The photo follow-up adds a separate front-label text endpoint under the existing OCR limits. The browser matches that text locally and displays individually sourced pack photos with possible and related variants. A selected variant opens editable formula review. [Verification](DEVELOPMENT_STATUS.md#product-photo-lookup-follow-up)

Package-front camera capture uses a user-initiated video preview and shares the existing still capture helpers. The file picker is available through the upload action. [Verification](DEVELOPMENT_STATUS.md#product-camera-preview-fix)

## ADR-021 Post-Codex repository audit hardening (OCR detector bounds, PostgREST column grants, and request cancellation)

Accepted on 2026-12-07. Setting `det_limit_side_len=1280` in `RapidOCR` without overriding its default `limit_type="min"` upscaled narrow or small images (`min(h, w) < 1280`) into multi-megapixel DBNet feature maps, causing `ONNXRuntimeError: bad allocation` during test suites and exposing a memory-exhaustion vector on cropped label strips. Configuring `det_limit_type="max"`, elevating Pillow's `DecompressionBombWarning` to an immediate header-level HTTP `422` rejection at 16 MP, and mapping ONNX/OS allocation errors to HTTP `503` keep OCR memory bounded without degrading sharp label reads.

For the optional Supabase workspace, `002_personal_workspace.sql` revokes `INSERT (user_id)` and `UPDATE (user_id)` from `authenticated` so `user_id` is always populated by `DEFAULT auth.uid()`. Because PostgREST `upsert` (`Prefer: resolution=merge-duplicates`) requires primary-key columns in the JSON payload, the browser workspace now issues `.insert(...)` when no preferences exist and `.update(...).not('user_id', 'is', null)` when updating saved preferences, and pads Base64URL JWT payloads before `atob()` validation. The analyzer UI now aborts in-flight `/api/analyze` requests on re-submission or `Clear`. [Verification](DEVELOPMENT_STATUS.md#full-repository-audit-and-bug-fixes-on-2026-12-07)
