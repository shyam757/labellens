# HANDOVER.md — Cross-Session & Cross-Model Continuity

**Last Updated:** 2026-12-16

**Current phase:** Mobile camera, photo OCR, cold-start resilience, and front-label product lookup hardened and verified locally on 2026-12-16 (`43/43` backend OCR & security tests, `34/34` frontend Vitest tests, clean Vite build). Ready for manual redeploy of **both** `labellens-api` and `labellens-web` on Render and physical-phone re-verification.

**Next work:** Test the live HTTPS app (`https://labellens-web-fwiw.onrender.com`) on a physical Android/iPhone device for camera/photo & mobile UX checks; optionally enable Supabase Free Tier for Personal Workspace or re-verify selected historical citations / India BIS tables.

**Recommended models for next phase (Physical-Device Verification / Optional Supabase or KB Expansion):**
- **Codex:** `GPT-5.4` *(or `GPT-6.2 Sol` in your Codex picker)* — **Medium** reasoning, **Standard** speed.
- **Gemini 4:** `Gemini 4 Neon` — **Medium** thinking *(use `Gemini 4 Hydrogen` with **Low** thinking for quick copy/commit tasks, or `Gemini 4 Carbon` with **High** thinking if verifying new primary scientific literature or India BIS tables)*.

---

## 1. Verified Workspace State

- **Mobile camera, photo OCR & cold-start hardening (2026-12-16).** Live inspection of `labellens-web-fwiw.onrender.com` and `labellens-api-278f.onrender.com` plus cross-browser mobile camera research revealed 6 mobile failure modes: (1) `labellens-web` was still serving an older frontend bundle while `labellens-api` had ~53.5s cold starts after idle sleep; (2) mobile Safari/WebViews require explicit `webkit-playsinline` + `safePlayVideo()` + metadata/polling readiness and `visibilitychange` cleanup to prevent black/frozen `<video>` previews and permanently disabled capture buttons; (3) Android `ImageCapture.takePhoto()` hangs or returns 4:3 sensor stills that mismatched 16:9 preview aspect ratios, discarding the Close-up Camera guide crop (and triple-lens phones often need the OS macro camera via `<input capture="environment">`); (4) iPhone `HEIC`/`HEIF` and empty-MIME Android gallery uploads were rejected before canvas JPEG transcoding; (5) `findProductsFromPhoto` rejected real front-of-pack photos when curved tubes clipped a `+` off `PA++++`, showed a different pack size, included `"non-stick"` copy, or had minor logo OCR typos; and (6) backend label extraction needed startup ONNX pre-warming, single-pass fast return on clear ≥8-token headed lists, flexible/garbled heading matching (`• Full lngredients:`), and unpunctuated INCI chemical-stem extraction for curved bottles. All 6 were fixed and verified (`ruff`, `43 passed` OCR/security pytest, `tsc`, `34 passed` Vitest, `vite build`). [Verification](docs/DEVELOPMENT_STATUS.md#mobile-camera-photo-ocr-and-cold-start-hardening-on-2026-12-16)

- **Hosted free-tier release & CI (2026-12-08).** Committed Phases 1–11 + audit fixes (`d3d0b56`) and pushed `main` to `https://github.com/shyam757/labellens.git`. GitHub Actions `LabelLens CI` run `47981995030` passed (`conclusion: success`). Render Blueprint deployed `https://labellens-api-278f.onrender.com` (`/health` 200 OK, `KB 0.5.3`, 53 ingredients; `/api/analyze` 200 OK with strict `Access-Control-Allow-Origin: https://labellens-web-fwiw.onrender.com`) and `https://labellens-web-fwiw.onrender.com` (200 OK with all 4 security headers). Added CI badge and live demo link to `README.md`. [Verification](docs/DEVELOPMENT_STATUS.md#hosted-free-tier-deployment-and-ci-verification-on-2026-12-08)

- **Full post-Codex repository audit (2026-12-07).** Inspected every backend, frontend, curated data (`KB 0.5.3`: 53 ingredients, 61 sources, 112 claims, 8 ambiguous aliases, 13 regulatory rules), product catalog (106 formulas, 33 photos), SQL, container, CI, and documentation file. Fixed RapidOCR `det_limit_type="max"` upscaling OOM + 16 MP header bomb handling (`backend/app/services/ocr.py`), broken `+` line continuations in `.github/workflows/ci.yml`, Supabase PostgREST `.insert`/`.update` column-grant compatibility and unpadded Base64URL JWT decoding (`PersonalWorkspace.tsx`, `personal.ts`), `/api/analyze` `AbortController` cancellation + active `Clear` button + `'stick'` form support in `ProductComparison.tsx`, parameter-tolerant WAV `Content-Type` + `Content-Length` pre-check in `routes/voice.py`, Nginx/Render security headers and SPA rewrites, and stale `KB 0.5.2` counts in `README.md`. Verified `115 passed` backend tests, `33 passed` frontend tests, PGlite RLS checks, `actionlint`, Render schema, `0` vulnerabilities in `pip-audit` and `npm.cmd audit`, and untouched original project briefs. [Audit log](docs/DEVELOPMENT_STATUS.md#full-repository-audit-and-bug-fixes-on-2026-12-07) · [ADR-021](docs/DECISIONS.md#adr-021-post-codex-repository-audit-hardening-ocr-detector-bounds-postgrest-column-grants-and-request-cancellation)

- **Android product lookup follow-up.** Product OCR retries sparse text and asks for a clearer front label if the retry still lacks detail. The provided front photo exposed a misread Himalaya logo and SPF marker. Lookup now corrects those when the same package family is readable. The exact voice transcript remains open. [Verification](docs/DEVELOPMENT_STATUS.md#android-product-lookup-follow-up)

- **Mobile HTTPS verification.** Chromium checked camera capture, permission denial, and spoken lookup with simulated media and the local API. WebKit verified product lookup through the upload fallback. Physical devices were unavailable to the session. [Verification](docs/DEVELOPMENT_STATUS.md#mobile-https-verification-on-2026-12-07)

- **Product camera repair.** **Take product photo** opens a live preview and captures a still for product lookup. The separate upload button opens the file picker. [Verification](docs/DEVELOPMENT_STATUS.md#product-camera-preview-fix)

- **Product photo lookup follow-up.** An unsuccessful typed or spoken lookup offers a front-label photo. The local scanner reads the packaging and presents possible matches and related products. There are sourced package photos for 33 catalog variants, with an editable ingredient review after the user selects one. [Verification](docs/DEVELOPMENT_STATUS.md#product-photo-lookup-follow-up)

- **Sunscreen catalog and branding follow-up.** Find Product now searches 103 sunscreen records and three other skincare products. The catalog distinguishes the Indian Himalaya Light Tint, Crème Gel, and Lotion and links their published ingredient panels. Product lookup handles the reported garbled transcript. The healthy header omits service and knowledge base versions and uses the new LabelLens mark. [Verification](docs/DEVELOPMENT_STATUS.md#sunscreen-catalog-and-branding-follow-up)

- **Product lookup and capture follow-up.** Find products by typed or dictated front-label text. The starter catalog contains three Indian formulas with links to their published ingredient lists and an editable review step. The preview uses a sage-and-pine palette. Close-up Camera can capture a few lines at a time, and the voice model is present in the local Compose cache. KB 0.5.3 expands evidence on fragrance contact allergy and UV filter exposure. [Verification](docs/DEVELOPMENT_STATUS.md#product-lookup-and-capture-follow-up)

- **Label photo quality follow-up.** The frontend requests a higher-resolution rear-camera stream, uses native still capture when available, and picks the sharpest of three nearby frames per live OCR attempt. The server preserves up to 3,200 pixels on the longest edge and bundles the English PP-OCRv5 recognizer. The benchmark improved from 11 to 31 of 33 exact names across three synthetic labels. Upload, crop retry, and editable review remain available. The original sunscreen photo and physical phone camera remain open checks. [Scanner verification](docs/DEVELOPMENT_STATUS.md#ocr-capture-quality-follow-up)

- **Phase 11.** Both containers built and became healthy. Browser checks passed on desktop and at 390 px. The running stack served analysis, market references, and OCR of a synthetic label. GitHub Actions is configured for code, dependency, database, and container checks. The Render template passed schema validation. [Release guide](docs/RELEASE.md) · [Verification](docs/DEVELOPMENT_STATUS.md#phase-11-verification-on-2026-12-06)

- **Phase 10.** KB 0.5.2 updates FDA and SCCS citations and narrows several scientific claims. The API caps JSON and multipart requests before parsing, applies production security headers, and returns consistent database-outage messages for analysis and OCR. Vitest and pytest were updated to patched versions. [Plan and plugin workflow](docs/PHASE_10_PLAN.md) · [Verification](docs/DEVELOPMENT_STATUS.md#phase-10-verification-on-2026-12-06)

- **Phase 9.** Phone layouts use wider touch targets, wrap long label names, and keep text fields readable. The native evidence dialog traps focus and returns it to the citation button. Analysis announces progress and moves focus to the completed report when appropriate. Vite proxies API calls through the frontend origin for LAN use. [Phase 9 verification](docs/DEVELOPMENT_STATUS.md#phase-9-verification-on-2026-12-06)

- **Phase 8.** Analyze a label, then choose a market under **Regulatory references**. The versioned catalog contains 13 reviewed provisions across EUR-Lex, FDA, and CDSCO sources. Published limits include their use conditions and review dates. Unverified entries stay visible. India’s BIS ingredient-specific tables still need primary-source verification. The local preview uses port 5178 and API port 8018. [Phase 8 verification](docs/DEVELOPMENT_STATUS.md#phase-8-verification-on-2026-12-06)

- **Phase 7.** Guests can compare two analyzed lists by canonical ingredient, reported function and reviewed evidence coverage. The optional workspace adds opt-in preferences, saved analyses, bookmarks, JSON export and permanent data deletion. The local preview uses frontend port 5177 and API port 8017. Supabase is currently unconfigured in that preview. [Workspace setup](docs/PERSONAL_WORKSPACE.md)

- **Voice dictation repair.** Voice mode records through MediaRecorder and uses local Faster Whisper on the LabelLens backend. The fixed preview runs on frontend port 5176 and API port 8016. The English model needs a one-time download; the current machine has the weights cached. See the [local setup](README.md#local-development-setup-verified-on-windows-powershell). The draft retains an explicit review step and flags uncertain words. Real microphone and accent checks remain open.

- **Phase 5.** `backend/app/services/assessor.py` assigns claim applicability for both analysis and explanations. The cards identify different routes, forms, categories, application modes, and lab evidence. They keep citations accessible and give inhalation findings and reviewed conflicts visible headings. Product context accepts optional percentages. The local Phase 5 preview uses frontend port 5175 and API port 8015.

- **Phase 4.** The analysis results include an on-demand summary, two supported follow-up questions, ingredient focus and claim-specific citations. The default uses JSON and curated statements. Ollama can select validated claim IDs on loopback. Optional PostgreSQL/pgvector supports repeatable seed import and consistent request snapshots. Thirteen claims have a simpler rendering under the same citation. Implementation is in `backend/app/api/routes/explain.py`, `backend/app/services/llm/`, `backend/app/repositories/`, `backend/migrations/` and `frontend/src/components/PlainLanguageSummary.tsx`. See [setup and API](docs/GROUNDED_EXPLANATIONS.md).
- **Local preview.** The Phase 4 frontend was verified at port 5174 with the API at 8014. The earlier API on 8000 was running the previous code. A real browser at 400 px completed analysis, selected Xanthan Gum, asked its function and opened its source drawer.

- **Git Branch:** `main` (Phase 0 committed at `23fa5dc`; Phases 1, 2A, 3, and Multi-Modal Photo/Camera OCR + Voice Input verified and ready to commit).
- **Original Briefs Preserved:** `LabelLens_Project_Brief.md` and `LabelLens_Project_Brief.pdf` untouched.
- **Phase 2B:** Added 29 reviewed ingredients across UV filters, solvents and emollients, formulation aids, and skincare actives. KB 0.5.0 has 50 ingredients, 57 sources, 104 claims, and 8 ambiguous aliases. New UV-filter entries separate exposure measurements from safety or efficacy.
- **Editorial UI refresh:** The local frontend uses an ivory, lilac, and plum palette, an original skincare hero, a responsive analyzer workspace, and updated results and source views. All three input modes remain available. The analyzer tabs support arrow-key navigation. Camera and microphone hardware checks remain open.
- **Short-name batch:** KB 0.4.0 contains 21 ingredients, 33 sources, 46 claims, and 8 ambiguous aliases. Added four fruit extracts, a separate grape seed extract, and Polysorbates 20 and 60. Spoken grade numbers also resolve when written as words. Bare Polysorbate stays unspecified unless the grade is confirmed. Incomplete botanical and fatty acid names offer possible matches and can be kept as printed without attribution to a specific ingredient.
- **OCR follow-up:** Partial or uncertain reads get one bounded retry with local contrast correction, shadow reduction, and sharpening. The review field isolates ingredient sections and omits nearby directions, warnings, and other packaging text. It retains the selected pass's raw OCR separately. Recognized names still prefill in close crops without a heading.
- **Label feedback follow-up:** KB 0.3.0 has 14 reviewed ingredients, 28 sources, 32 claims, and 3 ambiguous aliases. Added Shea Butter, Stearic Acid, Cetearyl Alcohol (Cetostearyl Alcohol), and Parfum. Phenoxyethanol was already covered. An unnumbered Polysorbate requires clarification; Polysorbate 80 has a reviewed record.
- **Input fixes:** Camera prefers an HD stream and waits for a playable frame. Local OCR uses a higher-resolution detector, preserves vertical ingredient lists, and retries once with enhanced contrast when no candidate text was extracted. Dictation supports three English locales, preserves phrases across speech events, waits for final recognition on Stop, and offers alternate readings when the browser supplies them.
- **Manual verification pending:** Automated tests used a rendered label and mocked speech events. Retest with the original packaging and microphone before marking the device check complete.
- **Completed in Multi-Modal Update (`ADR-009`):**
  - **Backend (`backend/app/`):**
    - `schemas/ocr.py` & `services/ocr.py`: Secure, ephemeral in-memory OCR (`rapidocr-onnxruntime` + `Pillow`) with strict magic-byte validation (JPEG/PNG/WebP), 5 MB limit, 16 MP decompression-bomb guard, EXIF stripping, `"Ingredients:"` block isolation, and `< 0.85` low-confidence token highlighting.
    - `api/routes/ocr.py`: `POST /api/ocr/extract` with dedicated per-IP sliding-window rate limiter (`20/min`).
    - `tests/test_ocr_security_and_extract.py`: `6` security & real-image OCR tests (`26/26` total backend Pytest checks green; `ruff check .` clean).
  - **Frontend (`frontend/src/`):**
    - 3-Tab Multi-Modal Input in `IngredientInputPanel.tsx`: **(1) Type or Paste**, **(2) Scan Label Photo** (`PhotoLabelScanner.tsx` supporting both live `getUserMedia` camera capture and file drag-and-drop/upload + mandatory editable confirmation gate), and **(3) Voice Dictation** (`VoiceIngredientInput.tsx` + `utils/speech.ts` using browser Web Speech API with spoken delimiter normalization + mandatory review gate).
    - `App.test.tsx`: `5/5` Vitest tests passing + `tsc -b` + `vite build` clean.

---

## 2. Verified Commands for Future Sessions

- **Voice repair.** See the [voice verification log](docs/DEVELOPMENT_STATUS.md#voice-dictation-verification-on-2026-12-05) for the API and frontend checks and the observed recognition limits.

- **Phase 5.** See [the verification log](docs/DEVELOPMENT_STATUS.md) for the backend, frontend, and live browser checks. A browser at 400 px verified that Zinc Oxide results and their summary respond to a change from spray to cream and display the entered concentration.

- **Phase 4** passed 76 backend and 10 frontend tests. PostgreSQL contract checks used a disposable local PGlite server with pgvector. The model transport and validation used mocked responses. No local Ollama weights or hosted database were exercised. [Commands and verification details](docs/DEVELOPMENT_STATUS.md)

- **Phase 2B:** From `backend/`, `.\.venv\Scripts\ruff.exe check --no-cache .` passed and `.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider` passed 42 tests with two existing dependency deprecations. From `frontend/`, `npm.cmd run typecheck`, `npm.cmd run test` (8 passed), and `npm.cmd run build` passed.
- **Editorial UI:** From `frontend/`, `npm.cmd run test` passed 8 tests. `npm.cmd run typecheck` and `npm.cmd run build` passed. The local app was inspected in Brave at desktop and a 400 px viewport.
- **Short names and OCR:** From `backend/`, `uv run --no-sync ruff check --no-cache .` passed and `uv run --no-sync pytest -o addopts= -q -p no:cacheprovider` passed 41 tests with two dependency deprecation warnings. From `frontend/`, `npm.cmd run test` passed 6 tests, and `npm.cmd run typecheck` and `npm.cmd run build` passed.
- **Label follow-up:** From `backend/`, `uv run --no-sync ruff check --no-cache .` passed and `uv run --no-sync pytest -q -p no:cacheprovider` passed all 28 tests (two existing dependency deprecation warnings). From `frontend/`, `npm.cmd run typecheck`, `npm.cmd run test` (5 tests), and `npm.cmd run build` passed.
- **Backend Lint & Tests:** `cd backend; uv run ruff check .; uv run pytest -v`
- **Frontend Checks & Build:** `cd frontend; npm.cmd run typecheck; npm.cmd run test; npm.cmd run build`

---

## 3. Next Action & Model Reminder for Next Session / Agent

1. On the Render-hosted HTTPS app (`https://labellens-web-fwiw.onrender.com`), test camera/photo capture, product lookup, mobile reflow, and microphone access / recording UI on a physical Android or iPhone (hosted transcription is unavailable on Render's 512 MB free instance). Test end-to-end voice transcription against a local HTTPS / Docker Compose instance with cached Whisper weights. Optionally enable Supabase Free Tier per [docs/PERSONAL_WORKSPACE.md](docs/PERSONAL_WORKSPACE.md) or re-verify historical citations / India BIS tables.
2. **Recommended Model Configuration (Stop for User Approval Before Starting Next Phase):**
   - **Codex:** `GPT-5.4` *(or `GPT-6.2 Sol`)*, **Medium** reasoning, **Standard** speed.
   - **Gemini 4:** `Gemini 4 Neon`, **Medium** thinking *(or `Gemini 4 Carbon` with **High** thinking for new primary scientific/regulatory curation; `Gemini 4 Hydrogen` with **Low** thinking for lightweight copy tweaks)*.
