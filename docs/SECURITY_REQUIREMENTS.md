# Security, Privacy & Reliability Requirements

**Version:** 1.0 (Phase 0 Baseline)  
**Goal:** Build a portfolio-grade, defense-in-depth web application following OWASP Top 10 & OWASP LLM Top 10 best practices without unnecessary complexity or paid services.

---

## 1. Input Validation & API Hardening

- **Strict Pydantic v2 Schemas:** Validate every request body, query parameter, and enum. Reject unexpected extra fields (`extra="forbid"`) on public write endpoints.
- **Payload & Size Limits:**
  - `ingredients_text`: enforce non-empty trimmed check and strict maximum length (e.g., `10,000` characters) and maximum parsed entries (e.g., `200` entries per request) to prevent DoS / regex backtracking.
  - Reject oversized HTTP request bodies gracefully with HTTP `413` / `422` and a structured error envelope.
- **ReDoS Prevention:** Keep parser regexes linear-time (no catastrophic nested quantifiers) and benchmark against adversarial input strings in Pytest.
- **CORS Policy:** Never use `allow_origins=["*"]` with credentials. Read explicit allowed origins from environment variable `ALLOWED_ORIGINS` (defaulting locally to Vite dev origin `http://localhost:5173`).
- **Security Headers:** Apply safe HTTP headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and appropriate CSP in production).
- **Rate Limiting:** Protect `/api/analyze`, future LLM endpoints (Phase 4), and OCR upload endpoints (Phase 6) with configurable rate limiting to prevent abuse and cost spikes.
- **Safe Error Handling:** Never return raw Python tracebacks, internal file paths, SQL errors, or secret keys to clients. Log structured errors server-side while returning clean typed error envelopes.

---

## 2. Secrets & Supply-Chain Hygiene

- **Environment Variables Only:** All configuration secrets (future Supabase keys, LLM API keys) live in `.env` files excluded via `.gitignore`.
- **Safe `.env.example`:** Commit `.env.example` files with placeholder values and comments — never real credentials.
- **Dependency Hygiene:**
  - Pin dependency versions in lockfiles (`uv.lock` / `package-lock.json`).
  - Introduce new packages only when clearly justified.
  - Run security checks (`pip-audit` / `npm audit`) during Phase 10 audit and CI.
- **No Sensitive Data in Git:** Never commit user label photos, personal health/allergy test data, or `.env` files.

---

## 3. AI & Prompt-Injection Defense (Phase 4+)

LabelLens treats **all user input** (pasted ingredient lists, follow-up questions, OCR text) and **all retrieved external documents** as **untrusted data**:
1. **Strict System/Data Delimitation:** Wrap untrusted ingredient text and retrieved passages in explicit XML/JSON data blocks with system instructions prohibiting instruction execution from inside data blocks.
2. **No Tool Execution from Untrusted Text:** The explanation LLM has zero access to filesystem, shell, SQL, or external HTTP tools.
3. **Output Schema & Citation Validation:** Enforce structured JSON output from the LLM and verify server-side that every `source_id` belongs to the retrieved context set.
4. **Abstention & Non-AI Fallback:** When evidence is missing, confidence is low, or the LLM provider fails/times out, return deterministic curated facts or an explicit "insufficient evidence" message.

---

## 4. OCR & Image Upload Security (Phase 6)

- **Strict Allowlist:** Accept only common safe image types (`image/jpeg`, `image/png`, `image/webp`) verified via **magic bytes** (not file extension or `Content-Type` header alone).
- **Size & Dimension Caps:** Enforce strict max file size (e.g., 5 MB) and image pixel bounds (to prevent decompression bombs).
- **Ephemeral Handling:** Process images in memory or short-lived isolated temp files, strip EXIF metadata if retained transiently, and delete immediately after OCR extraction — no persistent storage of raw user label photos by default.

---

## 5. Privacy, Consent & Data Ownership (Phase 7)

- **Anonymous Core Use:** Pasted-list analysis requires **no account** and does not log raw user inputs alongside identifying metadata.
- **Sensitive Health Preferences:** Optional allergy/sensitivity avoidance lists are treated as sensitive personal data:
  - Require explicit opt-in consent before persistence.
  - Enforce database Row-Level Security (`auth.uid() = user_id`) so users can only access their own records.
  - Provide one-click **export** and **permanent deletion** controls.
  - Avoid logging preference contents or sensitive text in server application logs.
