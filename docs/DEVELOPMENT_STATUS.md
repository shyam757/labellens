# Development Status

**Last Verified:** 2026-12-23

**Current phase:** LabelLens `v0.2.0` and Supabase Free Tier Personal Workspace (`buormtahdgdwnekpencx`, `ap-south-1`) are **live and verified** on Render (`labellens-web-fwiw.onrender.com` and `labellens-api-278f.onrender.com`).

**Next work:** Smoke-test live email sign-in, save, bookmark, JSON export, and permanent deletion in **Your workspace**; optional next milestone is **KB 0.5.4** historical citation & India BIS table verification. Recommended models: Codex `GPT-5.4` / `GPT-6.2 Sol` (`Medium` reasoning, `Standard` speed) or `Gemini 4 Neon` (`Medium` thinking).

---

## 1. Phase Progress Matrix

| Phase | Title | Status | Gate Verified? | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 0** | Initialization & Architecture | **Completed** | Yes (`23fa5dc`) | Full persistent spec suite, ADRs, roadmap & handover committed |
| **Phase 1** | Application Foundation | **Completed** | Yes | FastAPI + React/Vite/TS/Tailwind + `/health` + security headers + tests |
| **Phase 2A** | Curated Knowledge Base (10 Starter Records) | **Completed** | Yes | `KB 0.2.0`: 10 reviewed ingredients, 23 primary sources, 24 claims |
| **Phase 3** | Ingredient Identification & Analysis | **Completed** | Yes | `O(n)` INCI parser, deterministic resolver, `/api/analyze`, Cards + Evidence Drawer |
| **Phase 6** | Multi-Modal Photo/Camera OCR & Voice Input | **Completed (Pulled Forward Per User Request)** | Automated checks passed | Local RapidOCR and Faster Whisper, with editable confirmation for both |
| **Phase 2B** | Expand Knowledge Base (~50 Records) | Completed | Yes | Expanded to `KB 0.5.3`: 53 reviewed ingredients, 61 source records, 112 claims, and 8 ambiguous aliases |
| **Phase 4** | Grounded explanations | Completed | Yes | Bounded follow-ups, claim-bound citations, JSON/PostgreSQL retrieval, optional local Ollama selection and deterministic fallback |
| **Phase 5** | Context-Aware Assessment | Completed | Yes | Shared applicability checks for cards and summaries, separate inhalation findings, context badges, and known or unknown concentration notes |
| **Phase 7** | Personalisation & Comparison | **Completed (Live Supabase Wired)** | Yes (`buormtahdgdwnekpencx`, RLS verified) | Guest comparison + live free-tier Supabase Auth/PostgreSQL RLS workspace (`0` advisor lints, `401` anon denial verified) |
| **Phase 8** | Regulatory Intelligence | Completed | Automated checks and local HTTP smoke test passed | 13 source-linked EU, US, and India provisions, with product scope and unverified states |
| **Phase 9** | Mobile UI and Accessibility | Implemented | Real-browser keyboard, reflow, and automated accessibility checks | Mobile layout and touch targets, native evidence dialog, analysis feedback, and same-origin phone preview. Physical media permissions and assistive technology testing remain open. |
| **Phase 10** | Scientific, Security & Reliability Audit | Completed locally | Full repo audit & dependency scans passed; selected full-text re-reviews open | Line-by-line Phase 0–11 code/data/CI audit on 2026-12-07 fixed OCR OOM, CI curl syntax, PostgREST grants flow, JWT padding, and UI race conditions |
| **Phase 11** | Deployment & Portfolio Release | **Completed (Core Guest App Live)** | Yes (`d3d0b56`, CI `47981995030`, Render Free) | GitHub Actions CI passed; Render Docker API + Static Web live on free tiers with verified `/health`, `/api/analyze`, CORS, and security headers |

---

## Live v0.2.0 and Supabase Personal Workspace activation on 2026-12-23

- **Supabase Provisioning:** Created free-tier project `labellens` (`buormtahdgdwnekpencx`, `ap-south-1`, `ACTIVE_HEALTHY`) and applied `backend/migrations/002_personal_workspace.sql` (`ingredient_preferences`, `saved_analyses`, RLS policies, column-level grants, `export_labellens_data`, and `clear_labellens_data`). Supabase Security Advisor returned `0` lints.
- **Live Render Verification:**
  - `GET https://labellens-web-fwiw.onrender.com/` → `200 OK` with `Content-Language: en`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `<html lang="en">`, `<meta http-equiv="content-language" content="en">`, and `hreflang="en"` / `x-default`.
  - Active frontend bundle `/assets/index-WaGnys-I.js` verified containing the live Render API URL, Supabase URL (`https://buormtahdgdwnekpencx.supabase.co`), publishable key, and `notranslate` protection (zero `service_role` strings).
  - `GET https://labellens-api-278f.onrender.com/health` → `200 OK`, `Content-Language: en`, `Access-Control-Allow-Origin: https://labellens-web-fwiw.onrender.com`, `version: 0.2.0`, `knowledge_base_version: 0.5.3`, `reviewed_ingredient_count: 53`.
  - `GET https://buormtahdgdwnekpencx.supabase.co/rest/v1/saved_analyses?select=id&limit=1` with publishable key only → `401` (`42501` permission denied), confirming anonymous access is blocked.

---

## Browser-translation hardening, OCR section filtering, and v0.2.0 release on 2026-12-22

1. **Physical-Phone Camera Verification & OCR Section Isolation (`52a339b`):** Confirmed live phone camera/photo scanning works on `https://labellens-web-fwiw.onrender.com`, then tightened `_NON_INGREDIENT_SECTION_RE`, `_PACKAGING_LINE_RE`, and `_PROSE_OR_COMPANY_LINE_RE` in `backend/app/services/ocr.py` to strip `Method of Use`, prose application instructions, manufacturer/company addresses (`Pvt. Ltd.`, `Company`, `PIN`), customer care phones/emails/URLs, and `MRP` / `Best before` lines from `extracted_ingredients_text` (verified live on `https://labellens-api-278f.onrender.com/api/ocr/extract`: 8-line label extracted strictly `'Aqua, Glycerin, Zinc Oxide, Niacinamide, Phenoxyethanol, Parfum.'`).
2. **Browser Auto-Translation Protection & RFC 9110 Locale Sync (`frontend/src/utils/locale.ts`, `index.html`, UI components, `security.py`, `nginx.conf`, `render.yaml`):**
   - Preserved scientific integrity by keeping primary claims and regulatory text in verified English (`SUPPORTED_LOCALES = ['en']`) while adding `Content-Language: en` HTTP headers, `<meta http-equiv="content-language" content="en">`, and `hreflang="en"` / `hreflang="x-default"` links so browsers do not misdetect Latin botanical INCI lists as Latin/Italian.
   - Added an RFC 9110 `Accept-Language` parser (`parseAcceptLanguage`, `negotiateLocale`) supporting `q=` weights, `q=0` exclusions, and primary language subtags without naive substring matching, paired with `syncDocumentLanguage` (`document.documentElement.lang`, `content-language` meta, and `document.title`).
   - Protected brand wordmark, INCI names, candidate disambiguation targets, CAS/PubChem identifiers, synonyms, regulatory ingredient headings, and OCR review chips/textarea with `translate="no"` and `className="notranslate"` so browser page translation translates UI prose without corrupting chemical names.
3. **Version Alignment & Verification (`v0.2.0`):** Bumped `frontend/package.json` & `package-lock.json` to `0.2.0` (matching `APP_VERSION=0.2.0`), added `"lint": "tsc -b --noEmit"`, verified `npm.cmd run lint` (`0 errors`), `vitest run --maxWorkers=1` (`7 files, 38 passed`), `npm.cmd run build` (`✓ built in 15.41s`), `ruff check --no-cache .` (`All checks passed!`), `pytest tests/test_health_and_security.py` (`11 passed`), and tagged release `v0.2.0`.

---

## Mobile camera, photo OCR, and cold-start hardening on 2026-12-16

Live probing against `https://labellens-web-fwiw.onrender.com` and `https://labellens-api-278f.onrender.com` (observing a `53.54s` cold-start `/health` wake and `15.97s` initial cold ONNX load) combined with mobile Safari / Android Chrome WebRTC research identified and fixed six mobile failure modes across **Product Photo**, **Scan Live**, **Close-up Camera**, **Take Photo**, and **Upload Photo**:

1. **Mobile `<video>` Autoplay, Lifecycle & Native OS Macro Camera (`frontend/src/utils/labelPhoto.ts`, `PhotoLabelScanner.tsx`, `ProductPhotoInput.tsx`):** Added progressive 1080p → fallback `openRearCameraStream()`, `webkit-playsinline` + safe `.play()` invocation (`safePlayVideo`), `onLoadedMetadata`/`onCanPlay`/`onLoadedData` + 250 ms dimension readiness polling (so capture buttons and Live Scan never stay disabled on iOS/Android), `visibilitychange` stream cleanup (preventing orphaned black Android camera tracks), and visible **Phone Camera App** (`capture="environment"`) buttons for OS macro-lens autofocus on triple-camera phones.
2. **Android `ImageCapture.takePhoto()` Bypass & Exact Close-up Cropping (`frontend/src/utils/labelPhoto.ts`):** When the live camera stream already delivers ≥ 960 px, capture directly from `<video>` via `<canvas>` in ~15 ms (preserving the exact on-screen guide framing and avoiding Android camera HAL freezes); for lower-res streams, added a 1.5s `takePhoto()` timeout and center-matched aspect-ratio guide cropping (`cropStillToGuide`).
3. **iPhone HEIC/HEIF & Gallery Photo Transcoding (`frontend/src/utils/labelPhoto.ts`, `PhotoLabelScanner.tsx`, `ProductPhotoInput.tsx`):** Switched file inputs to `accept="image/*"` and transcoded non-server-native raster formats (`HEIC`, `HEIF`, `AVIF`, `BMP`, empty-MIME camera roll files) and oversized photos in-browser via `createImageBitmap` / `HTMLImageElement` fallback into ≤ `1280` px JPEGs under `2 MB`.
4. **Render Free-Tier Cold-Start Retry & Waking Status (`frontend/src/api/client.ts`, `App.tsx`, `PhotoLabelScanner.tsx`, `ProductPhotoInput.tsx`):** Added automatic `/health` wake + retry in `fetchOcrWithColdStartRetry` on remote `502`/`503`/`504` or transient cold-start drops, plus a 4-second `"Waking up the free label scanner…"` indicator, and background ONNX pre-warming (`warm_ocr_engine`) in `backend/app/main.py` lifespan.
5. **Live Camera Retry & Early Completion (`PhotoLabelScanner.tsx`):** Kept the camera stream alive after 5 frames with **Scan Again** and **Switch to Close-up** actions (eliminating the dead black preview state), tolerated single transient network hiccups, and completed early once ≥ 4 tokens reach ≥ 88% mean confidence.
6. **Real Packaging OCR & Front-Label Product Matching (`backend/app/services/ocr.py`, `frontend/src/utils/products.ts`, `ProductLookup.tsx`):** Added flexible/garbled heading detection (`• Full lngredients:`), unpunctuated curved-bottle INCI chemical-stem extraction, single-pass fast return on clear ≥ 8-token headed lists, fuzzy front-photo matching (clipped `PA+++`, retail pack-size differences, `"non-stick"` copy, common brand logo OCR typos), and a 1-tap **Switch to Scan Label Photo** bridge when a product isn't in the 106-item catalog.
7. **Observed Verification:** `ruff check --no-cache .` (`All checks passed!`), `pytest tests/test_ocr_security_and_extract.py tests/test_health_and_security.py` (`43 passed`), `npm.cmd run typecheck` (`0 errors`), `vitest run --maxWorkers=1` (`6 files, 34 passed`), and `npm.cmd run build` (`✓ built in 11.31s`).

---

## Hosted free-tier deployment and CI verification on 2026-12-08

- **Git Checkpoint & Remote Push:** Committed Phases 1–11 and 2026-12-07 audit fixes on `main` (`d3d0b56`, 150 files) and pushed to `https://github.com/shyam757/labellens.git` using Git's OpenSSL TLS backend (`git -c http.sslBackend=openssl push -u origin main`).
- **GitHub Actions CI:** Workflow `LabelLens CI` run [`47981995030`](https://github.com/shyam757/labellens/actions/runs/47981995030) completed with `conclusion: success`. Added the CI badge to `README.md`.
- **Render Blueprint Deployment (Free Tier, Manual Deploys):**
  - **Live API:** `https://labellens-api-278f.onrender.com/health` returned HTTP `200` (`{"status":"ok","service":"labellens-api","version":"0.2.0","environment":"production","knowledge_base_version":"0.5.3","reviewed_ingredient_count":53}`).
  - **Live Analysis & CORS:** `POST https://labellens-api-278f.onrender.com/api/analyze` with `Origin: https://labellens-web-fwiw.onrender.com` returned HTTP `200`, `Access-Control-Allow-Origin: https://labellens-web-fwiw.onrender.com`, `KB 0.5.3`, and `4` analyzed entries.
  - **Live Frontend:** `HEAD https://labellens-web-fwiw.onrender.com/` returned HTTP `200` with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(self), geolocation=()`.
- **Remaining Open Checks:** Physical Android/iPhone HTTPS camera & microphone testing on the live URL, optional Supabase Free Tier Personal Workspace enablement, and full-text re-verification of selected historical citations.

---

## Full repository audit and bug fixes on 2026-12-07

Every source, schema, SQL migration, curated scientific JSON file (`KB 0.5.3`: 53 ingredients, 61 sources, 112 claims, 8 ambiguous aliases, 13 regulatory provisions), published product catalog file (106 products, 33 package photos), test suite, container file, CI workflow, and documentation file was audited line-by-line after the Codex Phases 2B–11 build.

### Tool & Plugin Workflow Notes
- Local Python introspection (`rapidocr_onnxruntime` source inspection), PGlite PostgreSQL RLS execution (`@electric-sql/pglite`), `actionlint`, `check-jsonschema` (Render Blueprint schema), `pip-audit`, and `npm.cmd audit` verified runtime and deployment behavior directly without paid cloud services.
- Parallel subagent delegation hit per-minute model quota limits (`429 RESOURCE_EXHAUSTED`) and Windows desktop heap limits when spawning concurrent shells, so inspection and verification were completed deterministically via direct batched file reads and single sequential shell runs.

### Defects Found & Remediated
1. **RapidOCR Detector Upscaling Memory Exhaustion (`backend/app/services/ocr.py`):** `RapidOCR(det_limit_side_len=1280)` previously left `det_limit_type` at its library default `"min"`, upscaling narrow or small images (`640×220` test PNGs and wide cropped strips) into multi-megapixel DBNet tensors and triggering `ONNXRuntimeError: bad allocation` during `pytest`. Added `det_limit_type="max"`, promoted Pillow's `DecompressionBombWarning` at 16 MP into an immediate header-level HTTP `422`, and mapped `(ONNXRuntimeError, MemoryError)` cleanly to HTTP `503`.
2. **GitHub Actions Container Job Syntax Break (`.github/workflows/ci.yml`):** Replaced invalid `+` tokens on line 87 of the `containers` smoke-test `curl` command with Bash `\` line continuations.
3. **Supabase PostgREST Preference Save & Base64URL JWT Validation (`frontend/src/components/PersonalWorkspace.tsx`, `frontend/src/api/personal.ts`):** Replaced `.upsert(...)` (which requires primary-key columns in the JSON body, conflicting with `002_personal_workspace.sql`'s revoked `user_id` insert/update column privileges) with `.insert(...)` on initial save and `.update(...).not('user_id', 'is', null)` on subsequent updates. Added `=` padding before `atob()` in `isPublicSupabaseKey` so valid unpadded Base64URL `anon` JWTs are accepted while `service_role` keys remain blocked.
4. **Analyzer Cancellation Race & Sun-Stick Comparison Dropdown (`frontend/src/App.tsx`, `frontend/src/components/IngredientInputPanel.tsx`, `frontend/src/components/ProductComparison.tsx`):** Added `AbortController` cancellation to `executeAnalysis` and `handleClear`, kept `Clear` clickable while loading so users can cancel slow requests, and added `'stick'` to `ProductComparison` forms so sun-stick analyses transfer cleanly into Product A.
5. **Voice Route Hardening & Rate-Limit Bounds (`backend/app/api/routes/voice.py`, `backend/app/core/config.py`):** Added parameter-tolerant WAV `Content-Type` parsing (`audio/wav; codecs=1`, `audio/wave`, `audio/x-wav`), fast `Content-Length > MAX_WAV_BYTES` HTTP `413` pre-checking, and consistent `ge=0` validation across all four rate-limit settings.
6. **Reverse-Proxy & Static Hosting Hardening + Documentation Sync (`frontend/nginx.conf`, `render.yaml`, `README.md`):** Added `Permissions-Policy` and forwarded proxy headers in `nginx.conf`, added security headers and SPA `/* -> /index.html` rewrite rules in `render.yaml`, and updated `README.md` from stale `KB 0.5.2` (50 ingredients) to `KB 0.5.3` (53 ingredients, 61 sources, 112 claims, 13 regulatory rules, and 106 catalog products).

### Observed Verification Commands & Results (2026-12-07)

```powershell
# Backend lint & test suite (from backend/)
.\.venv\Scripts\ruff.exe check --no-cache .
# -> All checks passed!
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider --tb=short
# -> 115 passed, 2 skipped, 1 warning in 209.02s (0:03:29)

# Supabase RLS & column-privilege SQL suite (from project root)
$env:NODE_PATH = (Resolve-Path tmp/phase4-db/node_modules).Path
node backend/tests/check_personal_workspace.cjs
# -> Passed account isolation, guest denial, consent, export and permanent deletion checks.

# Frontend typecheck, Vitest suite, production build & npm audit (from frontend/)
npm.cmd run typecheck
# -> tsc -b --noEmit (exit 0)
npm.cmd run test -- --maxWorkers=1 --testTimeout=45000
# -> Test Files 6 passed (6) | Tests 33 passed (33)
npm.cmd run build
# -> ✓ built in 10.48s
npm.cmd audit --omit=dev
npm.cmd audit --audit-level=high
# -> found 0 vulnerabilities

# CI workflow, Render Blueprint schema, Compose config, Python dependency audit & Git hygiene (from project root)
& tmp/phase11/actionlint.exe .github/workflows/ci.yml
# -> exit 0 (0 issues)
uvx --no-progress check-jsonschema --schemafile tmp/phase11/render.schema.json render.yaml
# -> ok -- validation done
docker compose config --quiet
# -> exit 0
uvx --no-progress --from pip-audit pip-audit --path backend/.venv/Lib/site-packages
# -> No known vulnerabilities found
git -c core.safecrlf=false diff --check
# -> exit 0 (0 whitespace issues; LabelLens_Project_Brief.md and .pdf untouched)
```

## Android product lookup follow-up

The user verified that Android could take a product photo and produce a spoken product transcript. The reported photo read returned only `7` and `UONOS`, and the spoken search found no matching product. The product OCR endpoint previously treated any letters or numbers as a readable result. It now retries fragments with the existing image enhancement and returns an actionable error when neither pass reads enough text. Product search recognizes the spoken brand spelling `Himalayan` and formats such as `PA four plus` while preserving the existing check for conflicting ratings.

The user’s later front photo showed that OCR read `dimalaya` and `SPFI` while reading the product family and Light Tint variant correctly. Photo lookup now repairs those strings when the `Ultra Light Sunscreen` family is also readable. The normal market, SPF, PA and shade checks apply to the resulting candidate. Submitting the original photo transcript again uses the same correction. The exact voice input remains open because the user supplied the lookup error message.

```powershell
# From backend/
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
$env:LABELLENS_TEST_DATABASE_URL = $env:DATABASE_URL
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider --tb=short
.\.venv\Scripts\python.exe -B -m app.repositories.seed_postgres
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider tests/test_evidence_repositories.py --tb=short

# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1

# From the project root
docker compose -p labellens-phase11 up --build --wait --wait-timeout 180
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/lookup-retry/smoke.cjs
```

Ruff, frontend type-checking, and all 30 frontend tests passed. The first backend run passed 114 tests and had two timeouts while connecting to the disposable PostgreSQL fixture. After restarting and seeding that fixture, all four evidence-repository cases passed. Both rebuilt preview containers became healthy. The browser check found Himalaya Light Tint from the spoken spelling example, rejected a synthetic `7` and `UONOS` photo through the live API, and preserved the previous search text.

For the supplied photo, `npm.cmd run typecheck` and `npm.cmd run test -- --testTimeout=45000 --maxWorkers=1` passed all 31 frontend tests. `docker compose -p labellens-phase11 up --build --no-deps --wait --wait-timeout 180 web` rebuilt the frontend and reported it healthy. `node tmp/lookup-retry/himalaya-photo.cjs` used the local attachment supplied through `LABELLENS_TEST_PRODUCT_PHOTO`. At a 390 px mobile viewport, Chromium uploaded the image to local OCR, found Light Tint SPF 50 PA++++ on both searches, and opened the published ingredients for review.

## Mobile HTTPS verification on 2026-12-07

A disposable loopback HTTPS proxy forwarded browser requests to the unchanged local Docker preview. The automation accepted the private test certificate within each browser test context. No certificate was installed on the host and the listener bound only to `127.0.0.1`. Device inventory exposed no handset available to this session. Physical camera and microphone permissions, device-dependent autofocus, and performance on Android Chrome and iPhone Safari remain open.

```powershell
# From the project root after generating a temporary loopback certificate
node tmp/product-photo/https-preview.cjs
curl.exe -ksS https://127.0.0.1:8443/health
$env:LABELLENS_QA_ORIGIN = 'https://127.0.0.1:8443'
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/product-photo/camera-preview.cjs
node tmp/product-photo/https-mobile.cjs voice
node tmp/product-photo/https-mobile.cjs webkit
git -c core.safecrlf=false diff --check
```

All three browser checks passed at 390 px. Chromium opened and released the simulated camera, sent one captured image to real product OCR, and exercised permission denial and the explicit upload picker. Chromium also sent synthetic microphone audio to the real product dictation endpoint, let the user edit the transcript, and found Himalaya Light Tint. The WebKit test environment exposed no camera API. It displayed the upload fallback and found the same variant from the manufacturer’s front-label photo. The local HTTPS listener was used solely for these checks.

## Product camera preview fix

The previous **Take product photo** button opened a file input with a `capture` hint. Browsers that ignored that hint opened the file picker. The button now requests a video-only stream, prefers the rear camera, and shows a live preview with an explicit capture button. It uses the existing native still capture where supported and the video frame otherwise. A capture sends one image to product OCR. Closing the preview, completing a capture, or leaving the photo flow stops the stream, including a permission request that resolves after cancellation. Permission and camera errors give the user a separate upload option. [Browser camera API](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

```powershell
# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build

# From the project root
docker compose -p labellens-phase11 up --build --no-deps --wait --wait-timeout 180 web
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/product-photo/camera-preview.cjs
git -c core.safecrlf=false diff --check
```

Type-checking, all 29 frontend tests, and the production build passed. The rebuilt frontend became healthy. Chromium at 390 px used a simulated camera stream and the running OCR API to verify preview, capture, cancellation, camera cleanup, permission denial, and the separate file picker. Physical camera testing remains open.

## Product photo lookup follow-up

Find Product offers a package-front photo after a name lookup misses. The upload and mobile camera picker send the image to the LabelLens API. The `/api/ocr/product` route reuses local OCR, image validation, request caps, and throttling. It returns up to 400 characters of package text and discards the image after reading it. That text is editable and searches the same catalog used by typed and spoken lookup. When it identifies a brand but the exact variant is unclear, the app can offer candidate variants consistent with the readable label clues. The ingredient panel scanner is available from the photo fallback. [Camera input behavior](https://www.w3.org/TR/html-media-capture/)

Possible matches and related products display their market, formula source, and published package photo where available. Related results favor the same brand in the same market and category. There are 33 verified photo URLs across the 106 catalog entries. Free manufacturer, retailer and official label sources supplied the images. All 33 returned decodable image files in the source check. Entries without a verified image display their name and formula source. The user selects the variant before the editable formula loads. Physical camera testing is open. [Himalaya package variants](https://himalayawellness.in/products/himalaya-sun-protect-ultra-light-sunscreen)

```powershell
# From backend/, with the disposable evidence fixture
$env:LABELLENS_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -o faulthandler_timeout=45 -q -p no:cacheprovider --tb=short

# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build

# From the project root
docker compose -p labellens-phase11 up --build --wait --wait-timeout 180
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/product-photo/preview.cjs
git -c core.safecrlf=false diff --check
```

Ruff and 114 backend tests passed with one existing dependency warning. Nine regressions cover the new route, including a synthetic front label, empty read, file validation, and shared throttling. Frontend type-checking, 27 tests, and the production build passed. Both rebuilt Docker services became healthy. Chromium at 390 px reproduced a failed name lookup, uploaded the manufacturer’s Himalaya Light Tint pack photo, decoded the main and related product images, and loaded the selected formula for review. Local OCR read the brand, product family, and tint despite a misread SPF line. The cold test ran past its initial 45-second wait, and the warmed rerun passed with a longer OCR timeout. [Tested front photo](https://himalayawellness.in/cdn/shop/files/AmazonPDP-01.jpg?v=1748345092&width=1780)

## Sunscreen catalog and branding follow-up

Find Product now includes 103 sunscreen records across India (62), the United States (38), and South Korea (3), plus three Indian skincare products. The market and declaration source appear with each match. Indian retailer bestseller pages helped select common variants. Published formulas come from manufacturer pages, readable packaging photos, direct retailers, and US DailyMed Drug Facts labels. Firecrawl confirmed the Himalaya variant and retrieved the manufacturer's back-label image URLs. The added records use local JSON and deterministic search. [Nykaa sunscreen bestsellers](https://www.nykaa.com/bestselling-sunscreen/c/84766) · [NIH DailyMed](https://dailymed.nlm.nih.gov/dailymed/)

The exact reported transcript includes “Himalayas,” “light take,” and “SPF PA plus plus plus plus 50.” The lookup now interprets the known product transcription, checks for a conflicting tint, grade or market, and asks users to confirm an editable ingredient list. Himalaya Light Tint, Crème Gel, and Lotion each use their own pack declaration. The logo uses an original tag mark as the header and browser icon. The header shows a plain-language retry message during an outage. [Himalaya Light Tint product](https://himalayawellness.in/products/himalaya-sun-protect-ultra-light-sunscreen?variant=43405016039523) · [Light Tint ingredient panel](https://himalayawellness.in/cdn/shop/files/AmazonPDP-02.jpg?v=1748345092&width=2000)

The catalog records published declarations per market and variant. Conflicting ratings are omitted from metadata when the exact grade is unclear. Compare against the actual pack when formulas or shades differ. Physical phone and microphone accuracy remains open.

```powershell
# From the project root, with the disposable evidence fixture
node tmp/catalog/test-db.cjs
$env:PYTHONPATH = (Get-Location).Path + '\backend'
.\backend\.venv\Scripts\python.exe -B tmp/catalog/validate.py
docker compose -p labellens-phase11 up --build --wait --wait-timeout 180
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/catalog/preview.cjs
git -c core.safecrlf=false diff --check

# From backend/
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
$env:LABELLENS_TEST_DATABASE_URL = $env:DATABASE_URL
.\.venv\Scripts\python.exe -B -m app.repositories.seed_postgres
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -o faulthandler_timeout=45 -q -p no:cacheprovider --tb=short

# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build
```

Ruff, TypeScript, the Vite production build, and all 25 frontend tests passed. The database fixture initially timed out. After recreating and seeding the disposable fixture, all 105 backend tests passed with the existing FastAPI telemetry deprecation warning. The catalog audit submitted all 103 added records to the analysis schema and parser. The frontend suite found all 106 records by their published names and markets. Both rebuilt Docker services became healthy. At 390 px, Chromium verified the new logo and favicon, the hidden connection badge, the exact reported Himalaya transcript, all 44 published ingredients after review, and sun-stick analysis. `git diff --check` passed.

## Product lookup and capture follow-up

The voice error was reproduced as HTTP 503 on Compose. The model was present on Windows and missing from the container's separate volume. Copying the existing model cache into that volume restored transcription. New loopback Compose installs can download the model once and retry the held recording. Inference runs inside the LabelLens API. Product dictation disables the ingredient-specific language hints and lets the user edit the recognized name before lookup.

The new Close-up Camera mode guides users to frame a few lines, uses the camera light when supported and enabled, and allows successive areas of a label to be appended to the same editable draft. Photo upload, live scanning, and the native still and video fallback paths are available. The sage-and-pine palette uses two input tabs per row on phones and four per row on wider screens. [W3C camera controls](https://www.w3.org/TR/image-capture/)

Find Product searches a curated catalog of three Indian product variants without sending the name to a search provider. The Vaseline 175 ml label identity comes from Vaseline and Hindustan Unilever. The full published ingredient list comes from Tata 1mg. The other formulas come from their brand sites. Users confirm the variant and review the published list before analysis. [Vaseline India](https://www.vaseline.com/in/en/p/vaseline-gluta-hya-spf50-lightweight-sunscreen-lotion.html/08909106028340) · [Tata 1mg](https://www.1mg.com/otc/vaseline-healthy-bright-gluta-hya-luminous-defence-serum-burst-sunscreen-spf-50-pa-otc1143195) · [Neutrogena India](https://www.neutrogena.in/sun/ultra-sheer-sunscreen) · [CeraVe India](https://www.ceraveindia.com/ceramides-skin-care/moisturisers/moisturising-cream)

KB 0.5.3 has 53 reviewed ingredients. It adds published skin allergy evidence for linalool, hexyl cinnamal, and benzyl alcohol, a corrected SCCS assessment for octinoxate, and the TGA exposure assessment for ensulizole. Results expose sourced adverse effects for the selected context and keep unmatched ingredients visible. A package list rarely gives the concentration or formula data needed for a product-wide safety conclusion. [SCCS fragrance opinion](https://health.ec.europa.eu/document/download/392a791e-d831-4bb0-a449-7031bffcd6a4_en?filename=sccs_o_102.pdf) · [Linalool clinical study](https://doi.org/10.1111/cod.12163) · [SCCS octinoxate opinion](https://health.ec.europa.eu/document/download/3166a978-06de-4526-b25e-8d5a66943a2e_en?filename=sccs_o_294.pdf) · [TGA sunscreen review](https://www.tga.gov.au/resources/publication/corporate-reports/safety-review-seven-active-sunscreen-ingredients)

```powershell
# From backend/, with the disposable local PostgreSQL fixture
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
$env:LABELLENS_TEST_DATABASE_URL = $env:DATABASE_URL
.\.venv\Scripts\python.exe -B -m app.repositories.seed_postgres
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -o faulthandler_timeout=45 -q -p no:cacheprovider --tb=short

# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build

# From the project root
docker compose -p labellens-phase11 up --build --no-deps --wait --wait-timeout 180 api
docker compose -p labellens-phase11 up --build --no-deps --wait --wait-timeout 180 web
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
$env:LABELLENS_SCAN_ORIGIN = 'http://127.0.0.1:8080'
node tmp/phase11/product-followup.cjs
node tmp/phase11/label-close-up.cjs
$env:LABELLENS_VOICE_ORIGIN = 'http://127.0.0.1:5192'
node tmp/voice-check/preview-voice.cjs
```

Both Docker services are healthy. Ruff and 105 backend tests passed after reseeding the local PostgreSQL fixture, with the existing FastAPI telemetry deprecation warning. Frontend type-checking, 21 tests and the production build passed. Chromium at 390 px against port 8080 loaded the exact Vaseline listing, required review, resolved 16 of 34 ingredient names and opened the source drawer from the adverse-effects section. The scanner test used simulated native and fallback crops, verified the camera light control, joined two editable sections and stopped both camera tracks. A Chromium fake-microphone test reused the exact same WAV after a simulated 503 and reached the rebuilt API for transcription. Product mode also transcribed a synthetic product name through the rebuilt API. The palette check covered six widths from 320 to 1360 px and returned zero axe contrast violations for the tested views.

Physical phone camera and microphone performance, the original sunscreen tube, and the formula's concentrations remain unverified.

## OCR capture quality follow-up

The new report showed merged and misspelled text from a small ingredient panel. The submitted screenshot contains a thumbnail. The photo available to the original OCR request was unavailable for direct retesting. LabelLens now preserves up to 3,200 pixels on the longest edge and uses the bundled English PP-OCRv5 model with the existing detector and bounded CPU threads. The review can suggest known names with a missing space, such as `Polysorbate80`. An unspecified grade remains unresolved. [RapidOCR models](https://rapidai.github.io/RapidOCRDocs/main/en/model_list/) · [Bundled model license and checksum](../backend/app/assets/ocr/NOTICE.md)

The camera requests a 3840 × 2160 rear stream when the browser and device support it. Manual capture tries a native still and falls back to the video stream. Live scanning compares three nearby frames for sharpness and uses the best of the three for each OCR attempt. The existing OCR enhancement retry still corrects uneven light and sharpens text during processing. The photo and pixel limits remain 5 MiB and 16 MP. [Native still capture](https://developer.mozilla.org/en-US/docs/Web/API/ImageCapture/takePhoto) · [OCR image quality guidance](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html)

The local benchmark counted exact ingredient names across three synthetic labels with small text, glare, blur, and compression. The previous configuration read 11 of 33 names exactly. Preserving higher resolution with the previous recognition model read 27 of 33. Higher resolution with the English PP-OCRv5 model read 31 of 33. Accuracy on the original label and the camera output on physical phones remain unverified.

```powershell
# From backend/, with the local PostgreSQL fixture
$env:LABELLENS_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider

# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build

# From the project root
backend/.venv/Scripts/python.exe -B tmp/ocr-quality/benchmark.py
Get-FileHash backend/app/assets/ocr/en_PP-OCRv5_rec_mobile.onnx
docker compose -p labellens-phase11 up --build --wait --wait-timeout 180
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
$env:LABELLENS_SCAN_ORIGIN = 'http://127.0.0.1:8080'
node tmp/phase11/label-scanner.cjs
```

Ruff, 103 backend tests, frontend type-checking, 16 frontend tests, and the Vite production build passed. Pytest reported the existing FastAPI telemetry deprecation warning. The bundled model SHA-256 matched the upstream registry. Both rebuilt Docker services became healthy. The Chromium harness at 390 px checked upload, crop retry, live scanning, a simulated 2400 × 1350 native still, a 1250 × 720 video fallback, camera cleanup, and explicit confirmation before analysis.

## Label scanner follow-up

The reported screenshot showed garbled OCR and multiple extracts merged into a single entry. The original photo was unavailable. The focused OCR regression uses sample text from the reported failure. It checks that adjacent extracts are split, close spellings are offered, an unspecified Polysorbate grade remains unresolved, and an unreadable name remains visible. The original OCR text remains available.

Live mode uses the existing OCR endpoint. The browser samples up to five camera frames serially, crops to the guide, ranks each reading, and opens the selected draft for review. Upload and still-camera modes remain available. The crop control retries a selected region of an uploaded photo. Firecrawl supplied the browser camera requirements. [Camera permissions and secure contexts](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

```powershell
# From backend/, with the local PostgreSQL fixture
$env:LABELLENS_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider

# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build

# From the project root
docker compose -p labellens-phase11 up --build --wait --wait-timeout 180
docker compose -p labellens-phase11 up --build --no-deps --wait --wait-timeout 120 web
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/phase11/label-scanner.cjs
$env:LABELLENS_SCAN_ORIGIN = 'http://127.0.0.1:8080'
node tmp/phase11/label-scanner.cjs
```

Ruff and 102 backend tests passed with the existing FastAPI telemetry warning. Frontend type-checking, all 16 tests, and the container production build passed. The browser harness at 390 px passed against both the development preview and the rebuilt Docker preview on port 8080. It used an illustrative PNG and a synthetic camera stream to verify upload, crop retry, multiple live frame reads, camera cleanup, and confirmation before analysis. Physical camera use and the original sunscreen photo are still unverified.

## Phase 11 verification on 2026-12-06

Context7 supplied Compose readiness and service health guidance. Firecrawl retrieved the Render Blueprint reference, and the public Render schema validated the template. The Render CLI’s provider-side validator requires a workspace, so only structure was verified locally. The pinned GitHub Actions revisions were checked against their upstream release tags. This worktree has no Git remote. Hosted CI and the CI badge remain pending.

Backend lockfile sync, Ruff, and 101 tests passed with the local PostgreSQL fixture. Pytest reported the existing FastAPI telemetry deprecation warning. Frontend type-checking, all 16 tests, and the production build passed after a clean install in an isolated copy. Windows initially refused to replace an esbuild executable held by a running Vite process. The local dependencies were restored from the clean copy and type-checking passed in the original workspace. Both dependency audits reported zero known vulnerabilities.

```powershell
# From backend/
uv sync --locked --extra postgres
uv run --no-sync ruff check .
$env:LABELLENS_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
uv run --no-sync pytest -o addopts= -q -p no:cacheprovider
uvx --from pip-audit pip-audit --path .venv/Lib/site-packages

# From the clean frontend copy
npm.cmd ci --no-audit --no-fund
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build

# Frontend dependency audit
npm.cmd audit --audit-level=high

# From the project root
docker compose config --quiet
tmp/phase11/actionlint.exe -color .github/workflows/ci.yml
uvx check-jsonschema --schemafile tmp/phase11/render.schema.json render.yaml
docker compose -p labellens-phase11 up --build --wait --wait-timeout 180
& tmp/phase11/container-smoke.ps1
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/phase11/preview.cjs
```

Docker Desktop 29.6.2 built both images and reported healthy services. The frontend uses its own context so Windows Docker avoids stale backend test cache directories. The running stack served HTTP 200 at `http://127.0.0.1:8080/`, returned KB 0.5.2, and reported two matches and one unresolved grade for the sample label. It returned the EU zinc oxide reference and read a synthetic PNG through OCR. The backend runs as UID 10001. Both OCR and voice libraries imported, and the named model cache was writable. Containerized transcription with a model and real phone media permissions remain open.

The in-app browser connector could not reach localhost. The Playwright release harness exercised desktop at 1360 px and mobile at 390 px, including analysis, market selection, and keyboard focus restoration after closing a source. It recorded no browser warnings or errors. The README uses the captured screenshots.

## Phase 10 verification on 2026-12-06

The [Phase 10 plan](PHASE_10_PLAN.md) records the reusable plugin workflow. Firecrawl retrieved the SCCS opinion. Context7 supplied Starlette ASGI middleware guidance. The Supabase documentation connector confirmed the grants and row-level security checklist. The local policy fixture passed owner isolation, guest denial, consent, export, and deletion checks. The Computer Use connector could not open localhost, so the browser test used the local Playwright harness. CodeRabbit CLI was unavailable and the audit used local code inspection and regression checks.

The audit reviewed the wording and stored provenance of 104 claims across 50 ingredients. All 57 scientific source records and the market catalog were included in a reachability or DOI metadata sweep covering 59 unique targets after the citation corrections. That sweep recorded 47 HTTP 200 responses, four rate limits, three HTTP 503s, and five local connection errors. Some 200 responses were PubChem browser challenges. Alternate official retrieval confirmed selected sources, including the FDA monographs and the SCCS opinions. DOI metadata and access checks establish document identity or availability. Full-text support still needs independent re-review for the remaining claims, including the Health Canada records for pineapple and PEG-100 stearate and source-specific passages in older CIR reports.

KB 0.5.2 removes an unsupported absolute water safety statement, separates OTC skin protectant use from cosmetic use, and cites the FDA monograph for the function of zinc oxide and titanium dioxide. The titanium dioxide inhalation card now describes the studied product scenarios from the SCCS opinion. The EU court upheld annulment of the former classification cited by the card. [FDA M016](https://www.accessdata.fda.gov/drugsatfda_docs/omuf/monographs/OTCMonograph_M016SkinProtectantDrugProductsforOTCHumanUse09242021.pdf#page=3) · [SCCS titanium dioxide inhalation opinion](https://health.ec.europa.eu/publications/titanium-dioxide-tio2-used-cosmetic-products-lead-exposure-inhalation_en) · [EU Court judgment summary](https://curia.europa.eu/site/upload/docs/application/pdf/2025-08/cp250099en.pdf)

```powershell
# From backend/
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
$env:LABELLENS_TEST_DATABASE_URL = $env:DATABASE_URL
.\.venv\Scripts\python.exe -B -m app.repositories.seed_postgres
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider
uvx pip-audit --path .venv/Lib/site-packages

# From frontend/
npm.cmd audit
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build

# From the project root
$env:NODE_PATH = (Resolve-Path tmp/phase4-db/node_modules).Path
node backend/tests/check_personal_workspace.cjs
backend/.venv/Scripts/python.exe -B tmp/phase10-sources.py
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/phase9-qa/phase10.cjs
```

Both dependency scans reported zero known vulnerabilities after updating pytest to 9.2.0 and Vitest to 5.1.2. Ruff, 101 backend tests, 16 frontend tests, type-checking, and the production build passed. Pytest reported one existing FastAPI telemetry deprecation warning. The production-mode API smoke test returned the restrictive CSP and KB 0.5.2 through the local preview. Chromium passed at 320, 412, and 1280 pixels with no observed browser warnings, horizontal overflow, or automated accessibility violations in the exercised flows.

Security checks included CORS, request size enforcement before parsing, streaming limits, structured errors, rate limits, and the existing untrusted-evidence and citation tests. Failure coverage verified that the UI retains the typed list when the API drops, the model can fall back to curated evidence, and unavailable PostgreSQL returns the same 503 response for health, analysis, and OCR.

## Phase 9 verification on 2026-12-06

Firecrawl retrieved the W3C modal-dialog pattern. The reflow review followed the 320 CSS-pixel test width. Live camera and microphone access on a phone requires HTTPS. [Modal dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) · [Reflow](https://www.w3.org/WAI/WCAG21/Understanding/reflow.html) · [Media permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

```powershell
# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build
$env:LABELLENS_API_PROXY_TARGET = 'http://127.0.0.1:8018'
npm.cmd run dev -- --host 127.0.0.1 --port 5179 --strictPort

# From backend/
$env:LABELLENS_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider

# Browser QA from the project root using a temporary script and test dependencies
$env:LABELLENS_TEST_CHROME = "$env:LOCALAPPDATA\ms-playwright\chromium_headless_shell-1254\chrome-headless-shell-win64\chrome-headless-shell.exe"
node tmp/phase9-qa/mobile.cjs
node tmp/phase9-qa/mobile.cjs webkit
```

Chromium covered widths of 320, 412, and 1280 CSS pixels. WebKit covered an iPhone-sized 390 by 844 viewport. Both exercised input modes, the live API, regulatory results, long ingredient names, and evidence dialog keyboard focus. They observed no horizontal page overflow in the tested states, no axe-core WCAG 2.1 A/AA violations, and no browser warnings or errors. The WebKit environment lacked microphone access and verified the fallback to typed input. Physical iOS and Android hardware permissions and manual screen reader testing remain open. The in-app browser connector could not access localhost, so Playwright exercised the running preview. The proxy passed a separate PowerShell health and analysis check through port 5179.

Frontend typecheck, 15 tests, and production build passed. The focused keyboard regression was rerun after the final dialog change. Ruff passed and Pytest passed all 95 tests on rerun with one existing FastAPI telemetry deprecation warning. The first Pytest run had one PostgreSQL test-fixture connection failure.

## Phase 8 verification on 2026-12-06

Regulatory catalog 1.0.0 contains two EU references, nine US OTC sunscreen active ingredient references, and two Indian hexachlorophene provisions. The market overview for India links to CDSCO. Quantitative entries from the BIS ingredient tables remain unverified. Firecrawl government search located the FDA monograph and related orders. The sources were cross-checked against the [EU Cosmetics Regulation](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02009R1223-20260518), [FDA Monograph M020](https://www.accessdata.fda.gov/drugsatfda_docs/omuf/monographs/OTCMonograph_M020-SunscreenDrugProductsforOTCHumanUse.pdf), and [CDSCO Cosmetics Rules](https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadGazette_NotificationsFiles/Cosmetics%20Rules%202020.pdf#page=86).

```powershell
# From backend/, with the local PostgreSQL test fixture
$env:LABELLENS_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider

# From frontend/
npm.cmd run typecheck
npm.cmd run test -- --testTimeout=45000 --maxWorkers=1
npm.cmd run build
```

Backend lint passed. Pytest passed 95 tests with one existing FastAPI telemetry deprecation warning, including eight regulatory checks. Frontend typecheck, all 15 tests, and the production build passed. The frontend tests exercise on-demand retrieval, source links, unverified entries, and cancellation when the market changes.

```powershell
# Preview API, from backend/
$env:ALLOWED_ORIGINS = 'http://127.0.0.1:5178,http://localhost:5178'
.\.venv\Scripts\python.exe -B -m uvicorn app.main:app --host 127.0.0.1 --port 8018

# Preview UI, from frontend/ in another terminal
$env:VITE_API_BASE_URL = 'http://127.0.0.1:8018'
npm.cmd run dev -- --host 127.0.0.1 --port 5178 --strictPort
```

The preview returned HTTP 200 on port 5178. Using PowerShell `Invoke-WebRequest` against `POST /api/regulatory` on port 8018, an origin of `http://127.0.0.1:5178` was accepted. A leave-on sunscreen cream label with Zinc Oxide (nano), Phenoxyethanol, Polysorbate and Hexachlorophene returned the EU’s 25% and 1% references, the US’s 25% zinc oxide reference, and India’s exact-name CDSCO references. All three markets kept bare Polysorbate unverified. The Computer Use browser session could not open the local preview, so the visual review is pending.

## Phase 7 verification on 2026-12-06

The live local API resolved Glycerin and Glycerol to the same ingredient ID and preserved the ambiguous and unknown entries. The local preview served HTTP 200. Context7 supplied the Supabase setup and permissions documentation.

The PostgreSQL policy runner applied migration 002 to a disposable PGlite database with fixture Supabase roles and token subjects. It checked cross-account reads, updates and deletes, guest denial, consent, owner-only export and permanent deletion. The UI checks cover comparison and preference consent. Docker Desktop failed to start a local Supabase stack, and the preview has no Supabase URL or key. Real sign-in and account persistence through the Supabase Data API remain unverified.

```powershell
# Backend, from backend/
$env:LABELLENS_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
.\.venv\Scripts\ruff.exe check --no-cache .
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider

# Database policy tests, from the project root
$env:NODE_PATH = (Resolve-Path tmp/phase4-db/node_modules).Path
node backend/tests/check_personal_workspace.cjs
```

Pytest passed 87 tests with one existing dependency warning. Ruff and the PostgreSQL policy runner passed.

From `frontend/`, `npm.cmd run typecheck` and `npm.cmd run build` passed, and `npm.cmd run test -- --testTimeout=45000 --maxWorkers=1` passed 13 tests. The serial rerun avoided CPU contention from local stack startup. Computer Use timed out on the browser connection. The React UI tests exercised the comparison, and the running API verified how the test labels resolved.

## Voice dictation verification on 2026-12-05

The reported `network` error came from the browser's speech recognition service. LabelLens now records in the browser and posts the clip to `/api/voice/transcribe` for local processing. Voice recording works with a standard microphone API and the installed English model. The voice flow can retry transcription from the same clip if the API cannot be reached.

On two synthetic recordings, the local `small.en` model handled all four fruit extracts at normal level and after the clip was attenuated about 28 dB. It still marked grape as uncertain. In the sunscreen sample, it got five names and merged the spoken polysorbate grade into a misspelling. The review field leaves the output editable. The tests used synthetic speech, so accuracy with the user's own mic, accent and room noise remains unverified.

With the Hugging Face client offline, the running API decoded a quiet four-second clip into grape extract and apple extract. Startup and transcription together took about 82 seconds on the test computer. With the model loaded, Brave captured a quiet two-ingredient clip, transcribed it in about 11 seconds and completed the review and analysis at 400 px with external network requests blocked. An earlier live run timed out during concurrent model comparisons. A second run prompted a change to raw audio capture and a recording start cue after losing the first name.

From `backend/`, `.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider` passed 86 tests with the local PostgreSQL test database configured as in Phase 5 and one existing dependency warning. `.\.venv\Scripts\ruff.exe check --no-cache .` and `uv lock --check` passed. From `frontend/`, `npm.cmd run typecheck`, `npm.cmd run test -- --testTimeout=20000` (11 passed), and `npm.cmd run build` passed. The expanded timeout allowed for CPU contention during model comparisons.

## Phase 5 verification on 2026-12-05

The baseline had 74 backend passes and two optional database tests skipped, plus 10 frontend passes. Phase 5 uses the reviewed scope in KB 0.5.1. Regression fixtures exercise oral, in vitro, and conflicting claims without adding findings to the library.

From `backend/`:

```powershell
$env:LABELLENS_TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider
.\.venv\Scripts\ruff.exe check --no-cache .
```

Pytest passed **82 tests**, including the two PostgreSQL adapter tests against the local pgvector test database. Two existing dependency deprecation warnings appeared. Ruff passed and `git diff --check` reported no whitespace errors.

From `frontend/`, `npm.cmd run typecheck`, `npm.cmd run test` (11 passed), and `npm.cmd run build` passed. The live Brave check at 400 px used Zinc Oxide and Polysorbate with a supplied percentage and verified spray and cream findings, the summary and its citation drawer, and the layout width.

## Phase 4 verification on 2026-12-05

The pre-change baseline passed 42 backend and 8 frontend tests. KB 0.5.1 now includes a shorter statement on 13 of the 104 reviewed claims. The extraction, matching and evidence drawer remain available with every input mode.

From `backend/`, the following PowerShell commands exercised the optional database on a disposable loopback PGlite server with pgvector. The two imports both reported KB 0.5.1. The test suite passed **76 tests**, including API checks with both storage adapters, with two existing dependency deprecation warnings.

```powershell
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55341/postgres?sslmode=disable'
.\.venv\Scripts\python.exe -B -m app.repositories.seed_postgres
.\.venv\Scripts\python.exe -B -m app.repositories.seed_postgres
$env:LABELLENS_TEST_DATABASE_URL = $env:DATABASE_URL
.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider
.\.venv\Scripts\ruff.exe check --no-cache app tests
uv lock --check
```

Ruff passed and uv confirmed the lockfile. From `frontend/`, `npm.cmd run typecheck`, `npm.cmd run test` (10 passed), and `npm.cmd run build` passed. A 400 px Brave session exercised the real frontend, API, focused summary and source drawer. Model-selection tests used mocked Ollama responses, including offline, invalid citations, mismatched sources, and unsupported text. Live inference with model weights and deployment to Supabase remain unverified.

## Previous verification results for Phase 2B on 2026-12-05

- Combined drafts passed Pydantic schema, link, and alias integrity checks before promotion. The promoted data passed the full backend suite, including the new mixed-label API test.
- Backend: `.\.venv\Scripts\ruff.exe check --no-cache .` passed. `.\.venv\Scripts\python.exe -B -m pytest -o addopts= -q -p no:cacheprovider` passed 42 tests with two dependency deprecations. The sandboxed test run had one existing temporary-directory access error, resolved on the approved rerun.
- Frontend: `npm.cmd run typecheck`, `npm.cmd run test` (8 passed), and `npm.cmd run build` passed.

## Previous Verification Results (Short Names and OCR — 2026-12-05)

- **Editorial theme follow-up:** `npm.cmd run test` passed 8 frontend tests, including hero navigation and keyboard input mode selection. `npm.cmd run typecheck` and `npm.cmd run build` passed. The app was inspected in Brave at desktop and a 400 px responsive viewport.

- Backend: `uv run --no-sync ruff check --no-cache .` passed. `uv run --no-sync pytest -o addopts= -q -p no:cacheprovider` passed 41 tests, with two dependency deprecation warnings. Added coverage for botanical shorthand, written and spoken polysorbate grades, ambiguity preservation, ingredient-only extraction, safe retry selection, and real RapidOCR on a synthetic label with faint print and uneven lighting.
- Frontend: `npm.cmd run test` passed 6 tests. `npm.cmd run typecheck` and `npm.cmd run build` passed. The new UI test verifies that **Keep as printed** preserves the original name without choosing a suggested ingredient.
- Device checks on the original packaging and microphone remain open.

## 3. Previous Verification Results (First Label Feedback Follow-Up — 2026-12-05)

- Backend: `uv run --no-sync ruff check --no-cache .` passed. `uv run --no-sync pytest -q -p no:cacheprovider` passed all 28 tests with two dependency deprecation warnings. The suite includes real RapidOCR on a recreated vertical label, a bounded OCR retry, and exact vs. ambiguous resolution for the reported names.
- Frontend: `npm.cmd run typecheck`, `npm.cmd run test` (5 passed), and `npm.cmd run build` passed. The dictation test verifies a browser result split across events, a final result arriving after Stop, the selected locale, and manual selection of an alternative.
- Manual camera, microphone, and original packaging checks remain open.

## 4. Previous Verification Results (Multi-Modal Update — 2026-12-05)

### Backend (`backend/`)
- `uv run ruff check .`: **Passed** (`All checks passed!`)
- `uv run pytest -v`: **Passed** (`26 passed in 9.64s`):
  - `test_health_and_security.py` (`6/6`)
  - `test_knowledge_integrity.py` (`7/7`)
  - `test_parser_and_analyze.py` (`7/7`)
  - `test_ocr_security_and_extract.py` (`6/6`): spoofed SVG/XSS magic-byte rejection (`422`), corrupt PNG handling (`422` without traceback), `> 5 MB` payload rejection (`413`), `"Ingredients:"` block isolation + `< 0.85` low-confidence token flagging, real `RapidOCR` synthetic label extraction, and OCR rate limiting (`429`).

### Frontend (`frontend/`)
- `npm.cmd run typecheck` (`tsc -b --noEmit`): **Passed** (0 errors)
- `npm.cmd run test` (`vitest run`): **Passed** (`1 test file, 5 passed`):
  - Health status pill & empty submission alert
  - CoverageSummaryBanner, IngredientCard, unknown visibility & EvidenceDrawer modal
  - Ambiguous resolution confirmation flow
  - Photo OCR upload + low-confidence highlighting + mandatory confirmation gate prior to `/api/analyze`
  - Voice dictation transcript delimiter normalization + mandatory confirmation gate prior to `/api/analyze`
- `npm.cmd run build` (`tsc -b && vite build`): **Passed** (`dist/` built cleanly in `7.47s`)
