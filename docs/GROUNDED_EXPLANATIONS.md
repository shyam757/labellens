# Grounded ingredient explanations

After analyzing a label, open **Show summary**. Choose a matched ingredient to focus the answer. **What does it do?** selects reviewed formulation functions. **What evidence applies here?** includes reviewed claims for the selected exposure route and use. Each bullet includes its studied use, limitation and a button that opens its supporting passage. Ambiguous ingredients become eligible after the user confirms a suggested match.

### Default local setup

The usual backend and frontend commands in the README work without extra dependencies. `POST /api/explain` takes an `analysis` object with the same fields as `POST /api/analyze`, plus optional `question`, `ingredient_id`, and `knowledge_base_version`. The browser sends the original submitted values. A KB version mismatch returns HTTP 409 and prompts a fresh analysis.

The server answers the two supported questions above and abstains on other questions. It can return up to four cited bullets. The API reports `curated` for deterministic selection, `ai` for validated local model selection, `insufficient` for missing applicable evidence, and `abstained` for unsupported questions. Each claim can carry a shorter `plain_statement` under the same source. Otherwise the bullet uses the original statement.

### Optional local model

In an existing local Ollama installation, use `ollama list` to identify an installed GGUF model. In `backend/.env`, set `LLM_PROVIDER=ollama` and `OLLAMA_MODEL` to its exact tag, then restart the backend. The adapter uses the loopback address in `OLLAMA_BASE_URL` (default `http://127.0.0.1:11434`). Ollama also supports running its daemon with `OLLAMA_NO_CLOUD=1`. [Ollama local configuration](https://docs.ollama.com/faq)

The provider selects claim IDs with their source IDs. The server supplies the wording and rejects the entire selection if any citation fails validation. Only the supported question, product category/form/use and reviewed claim data enter the prompt. Missing weights, an unavailable model, an invalid selection or a timeout returns the curated summary. The app does not download models.

### Optional PostgreSQL and pgvector

Use an empty local PostgreSQL database with pgvector installed. A local Docker setup can use the project's official pgvector image and a loopback-only port mapping. For an existing Supabase project, use its PostgreSQL connection string from **Connect**, with TLS and a direct or session-mode connection. Keep credentials in the backend environment. [pgvector setup](https://github.com/pgvector/pgvector) · [Supabase connection options](https://supabase.com/docs/guides/database/connecting-to-postgres)

1. From `backend/`, run `uv sync --locked --extra postgres`. Put the database connection string in `DATABASE_URL` in the local `.env`. For example, a locally authenticated database named `labellens` can use `postgresql://localhost/labellens`.
2. Run `.\.venv\Scripts\python.exe -m app.repositories.seed_postgres` with a role permitted to create the extension and schema. The import validates the JSON bundle first and transactionally replaces the contents of the application's `labellens` tables. It stores reviewed claims, their permitted passages, source metadata, reviewed ingredients and curated aliases. Re-run it after a KB update.
3. For a separate read-only API login, grant it usage on the `labellens` and pgvector extension schemas and SELECT on the tables in `labellens`. Set the API's `DATABASE_URL` to that login and `REPOSITORY_BACKEND=postgres`, then restart the API. Check `/health` for the expected KB version and ingredient count. Set `REPOSITORY_BACKEND=json` to use the local files again.
4. To test against an already seeded disposable database, set `LABELLENS_TEST_DATABASE_URL` in the test process and run `.\.venv\Scripts\python.exe -m pytest tests/test_evidence_repositories.py`. These tests only read the database.

Both repositories rank eligible evidence by shared vocabulary using fixed, 256-dimensional local vectors. PostgreSQL uses pgvector for ranking. Eligibility is determined by the resolved ingredient IDs, reviewed status, question and exposure context before ranking. Each PostgreSQL analysis or explanation reads one consistent snapshot.
