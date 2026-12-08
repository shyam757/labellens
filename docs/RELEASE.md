# LabelLens release guide

Phase 11 prepares a local container build, automated checks, and an optional hosted demo. Follow the [plugin workflow](PHASE_10_PLAN.md#make-the-most-of-connected-plugins) when checking release tooling and record the results in [development status](DEVELOPMENT_STATUS.md).

1. Build the Python API and static frontend from their lockfiles. Run both behind one local URL and verify health and sample analysis.
2. Verify the test workflow for the API, frontend, and container smoke checks. Record a hosted CI badge after the first observed workflow run.
3. Prepare the free-tier hosting template and portfolio README. Get approval before connecting a repository to a host or publishing the app.

## Local containers

Start a Linux Docker engine. From the repository root:

```powershell
docker compose config --quiet
docker compose up --build --wait --wait-timeout 180
Invoke-RestMethod http://localhost:8080/health
```

Open [the preview](http://localhost:8080/). Compose binds the frontend to loopback and routes `/api` and `/health` to the backend on the private Compose network. PNG, JPEG, and WebP label upload use the same origin. For browser camera and microphone access on a physical phone, put the app behind HTTPS. See the [local development guide](../README.md#local-development-setup-verified-on-windows-powershell) for a LAN test with manual input and photo uploads.

The first voice recording starts a one-time download of the English model if its weights are missing. Wait for the download, then use **Retry clip** to transcribe the same recording. LabelLens keeps the clip in the browser for the retry and transcribes it on the API server. Compose stores the weights in the named `voice-models` volume. To set up dictation before recording, run the download yourself.

```powershell
docker compose exec api python -c 'from faster_whisper.utils import download_model; download_model("small.en", use_auth_token=False)'
```

`docker compose down` stops the services and keeps the model volume. Set `$env:VOICE_AUTO_DOWNLOAD = 'false'` before starting Compose to use only weights already in the volume. To run on another local port, set `$env:LABELLENS_PORT = '8081'` before starting. Rate limits in this local proxy setup are shared by clients using the same proxy address.

## Hosted demo template

[render.yaml](../render.yaml) defines a static frontend and a Docker API using the free web service plan. Automatic deployments are disabled. After repository and publication approval, use a Render Blueprint or create the services manually from the file.

- Set `VITE_API_BASE_URL` to the API’s assigned HTTPS origin at frontend build time.
- Set `ALLOWED_ORIGINS` to the static site’s assigned HTTPS origin. For the first setup, update these variables and redeploy once the actual service URLs are assigned.
- Keep credentials and personal data outside the build. If enabling account features later, use a Supabase publishable key and separately verify sign-in and data isolation.
- Test the static build, health, sample analysis, citations, and mobile input on the public HTTPS URLs before sharing. Use the local stack for media features until OCR and voice have been verified under the host’s memory and request limits.

The free web service can sleep when idle and its filesystem is temporary. Budget for cold starts and on-demand model downloads or use a host with adequate resources and a persistent model cache. [Render free service limits](https://render.com/docs/free) · [Blueprint specification](https://render.com/docs/blueprint-spec)

## Release checks

[CI](../.github/workflows/ci.yml) checks both lockfiles, Python lint and tests with a disposable pgvector database, frontend typecheck and tests, the production build, dependency advisories, and a Compose smoke test. Once the first hosted run completes, add a badge linked to that workflow. Capture desktop and phone recordings with illustrative sample labels before publishing the demo.
