# LabelLens

[![LabelLens CI](https://github.com/shyam757/labellens/actions/workflows/ci.yml/badge.svg)](https://github.com/shyam757/labellens/actions/workflows/ci.yml)

Cosmetic labels list ingredients, while useful evidence often depends on concentration, route of exposure, and product form. LabelLens turns a label into an ingredient-by-ingredient report with citations, reviewed use conditions, and visible gaps in coverage.

**Release status.** Hosted on Render free tiers at [labellens-web-fwiw.onrender.com](https://labellens-web-fwiw.onrender.com) (backed by `labellens-api-278f.onrender.com`; free-tier cold starts take ~30–60s after 15 minutes idle, and hosted voice dictation is unavailable on the 512 MB free instance because Whisper model weights are not bundled and auto-download is disabled). Run the full stack locally with Docker Compose for local voice dictation. [Development status](docs/DEVELOPMENT_STATUS.md) · [Release guide](docs/RELEASE.md)

## Try a label

1. Choose **Mineral sunscreen cream** or enter `Zinc Oxide, Phenoxyethanol, Polysorbate`. Leave Polysorbate for confirmation unless the label gives a grade.
2. Compare **Cream** and **Spray** to see how the report distinguishes evidence for skin application from inhalation findings. Open a citation to inspect its source and study conditions.
3. Open **Regulatory references** and switch between markets. Each reviewed rule has a date, use conditions, and a primary source.

The app also includes a published product lookup (covering 106 source-linked sunscreen and skincare declarations by name or front-label photo), plus direct ingredient label scanning and English dictation clips. Both media input modes show an editable draft for confirmation. Compare two labels as a guest, or optionally configure an account workspace for saved reports and ingredient preferences. [Workspace setup](docs/PERSONAL_WORKSPACE.md)

![LabelLens desktop preview with the three ingredient input modes](docs/screenshots/labellens-desktop.png)

[Phone-sized results screenshot](docs/screenshots/labellens-mobile.png)

## Architecture

```mermaid
flowchart LR
    A["Paste, label photo, or English dictation"] --> B["React review and product context"]
    B --> C["FastAPI parser and ingredient resolver"]
    D["Versioned JSON or optional PostgreSQL"] --> C
    C --> E["Context assessment and claim citations"]
    E --> F["Evidence cards and grounded summary"]
    C --> G["Market references from a versioned catalog"]
    B -. optional account .-> H["Supabase workspace"]
```

The React and TypeScript frontend uses Vite and Tailwind CSS. FastAPI and Pydantic validate API inputs. RapidOCR and Faster Whisper run on the API server. Curated summaries work with the bundled data. Optional Ollama selection is constrained to reviewed claim IDs that the server validates and cites. [Architecture](docs/ARCHITECTURE.md) · [Grounded explanations](docs/GROUNDED_EXPLANATIONS.md)

## Run with Docker

From the repository root, with a running Linux Docker engine and Compose:

```powershell
docker compose up --build --wait
```

Open [LabelLens](http://localhost:8080/). The frontend proxies API requests to the private backend service. Set `LABELLENS_PORT` before starting Compose if port 8080 is busy. Use `docker compose down` to stop the stack. [Health checks and voice model setup](docs/RELEASE.md)

## Local Development Setup (Verified on Windows PowerShell)

### Prerequisites
- **Python:** 3.12+ and [`uv`](https://docs.astral.sh/uv/) (`0.12+`)
- **Node.js:** 22.12+, 24 LTS, or 26+ (Note: if Windows PowerShell blocks `npm.ps1`, run `npm.cmd` as shown below)

### 1. Start the Backend API (`http://localhost:8000`)

Open Terminal 1 from the repository root:
```powershell
cd backend
uv sync --locked
uv run --no-sync uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- Interactive OpenAPI docs (development mode): http://localhost:8000/docs
- Health endpoint: http://localhost:8000/health

To use Voice Dictation, download the local weights once after `uv sync`. From `backend/`, run:

```powershell
.\.venv\Scripts\python.exe -c 'from faster_whisper.utils import download_model; download_model("small.en")'
```

Open **Voice Dictation**, record up to 30 seconds and stop to review the transcript. Audio goes to the LabelLens backend for transcription in memory. After setup, the local model can transcribe while offline. The first clip also loads the model into memory and can take more than a minute on older hardware. The backend reads its model name or local model directory from `VOICE_MODEL`.

### 2. Start the Frontend Web App (`http://localhost:5173`)

Open Terminal 2 from the repository root:
```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```
Open http://localhost:5173 in your browser. Click any of the three illustrative sample pills (*Mineral sunscreen cream*, *Mineral sunscreen spray*, or *Hydrating serum*) and click **Analyze Ingredients** to explore cards, route separation, ambiguity confirmation, and the **Evidence Drawer**.

Both services have local defaults. Copy an `.env.example` to `.env` when you need a new configuration file for custom settings.

For a phone on your local network, leave `VITE_API_BASE_URL` unset and run `npm.cmd run dev -- --host 0.0.0.0` on a trusted network. Open the computer’s LAN address on port 5173 from the phone. Vite forwards `/api` and `/health` to the backend on the computer. If the backend uses a different port, set `LABELLENS_API_PROXY_TARGET` in the frontend terminal before starting Vite.

The phone’s live camera and microphone require a secure browsing context. A plain HTTP LAN preview supports typed input and photo uploads. Use HTTPS to test in-app camera and voice. For a production build, route `/api` and `/health` to the backend on the same HTTPS origin, or set `VITE_API_BASE_URL` before building and configure the backend to allow that frontend origin.

### 3. Run Linting, Type-Checks, Tests & Production Build

**Backend:**
```powershell
cd backend
uv sync --locked --extra postgres
uv run --no-sync ruff check .
uv run --no-sync pytest
```

**Frontend:**
```powershell
cd frontend
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
```

The [CI workflow](.github/workflows/ci.yml) also configures PostgreSQL with pgvector, dependency audits, and a container smoke test. The verification log records results and skipped environments. [Verification commands and results](docs/DEVELOPMENT_STATUS.md)

## Evidence and privacy

KB 0.5.3 contains 53 reviewed ingredient records, 61 sources, 112 claims, and 8 ambiguous aliases, alongside 13 versioned regulatory reference rules across the EU, US, and India. The report separates documented hazard, applicability to the selected exposure, evidence strength, and regulation. It preserves unmatched ingredients and asks the user to resolve ambiguous names. A label alone cannot establish concentration, SPF, finished-product compliance, or personal allergy risk. Some claims still need full-text re-verification. The app provides educational ingredient information. [Scientific integrity](docs/SCIENTIFIC_INTEGRITY.md)

The API caps uploads before parsing. Accepted multipart uploads may temporarily use the host’s temporary storage before OCR reads the image and strips metadata. Guest analysis works without an account. An optional account workspace uses opt-in consent and database row policies. API rate limits apply per process. Hosted sign-in and physical phone media permissions still need testing. [Security requirements](docs/SECURITY_REQUIREMENTS.md) · [Phase 10 audit](docs/DEVELOPMENT_STATUS.md#phase-10-verification-on-2026-12-06)
