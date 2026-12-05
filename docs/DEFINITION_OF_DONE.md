# Definition of Done (DoD)

A phase or pull request is **only** considered "Done" when **every applicable gate below** is verified by actual observation (never assumed).

---

## 1. Functional & Scope Gate
- [ ] All deliverables for the current phase are implemented; zero scope creep into unapproved later phases.
- [ ] Existing working code, user edits, and original project briefs remain intact.
- [ ] Meaningful empty, loading, error, and partial-result states are implemented and verified.

## 2. Scientific Integrity Gate
- [ ] Zero aggregate product safety scores, toxicity ratings, or red/green universal danger badges.
- [ ] Every factual scientific claim links to a verified `EvidenceSource` ID (zero fabricated URLs, DOIs, quotes, or limits).
- [ ] Hazard, exposure-specific risk context, evidence strength, and regulatory status remain distinct fields.
- [ ] Exposure routes (`topical` / `oral` / `inhalation`) are strictly separated.
- [ ] Unknown and ambiguous ingredients remain explicitly visible; spelling guesses are never silently auto-accepted.
- [ ] Unreviewed `"draft"` records are never surfaced as verified results.

## 3. Security & Privacy Gate
- [ ] All API inputs validated with strict Pydantic v2 constraints (types, enums, max lengths, max counts).
- [ ] No secrets, credentials, `.env` files, or private user data tracked in Git; `.env.example` stays up to date.
- [ ] CORS origins are explicitly configured (no wildcard `*` with credentials).
- [ ] No raw stack traces or sensitive input contents leaked in API error responses or logs.
- [ ] Untrusted text (ingredient lists, OCR output, retrieved docs) is never executed or injected unsafely.

## 4. Testing & Build Verification Gate
- [ ] Backend unit, integration, and scientific-integrity tests (`pytest`) run and pass with exact command output reported.
- [ ] Frontend type-check (`tsc`), lint, unit tests (`vitest`), and production build (`vite build`) pass with exact command output reported.
- [ ] Any failing check or known limitation is reported honestly — never concealed or skipped.

## 5. Documentation & Handover Gate
- [ ] `README.md` setup/run commands reflect actual verified commands.
- [ ] `docs/DEVELOPMENT_STATUS.md` updated with observed test results and phase state.
- [ ] `docs/DECISIONS.md` updated for any architectural or dependency decision made.
- [ ] `HANDOVER.md` updated with changed files, blockers, and the exact next recommended step.
- [ ] Clean Git checkpoint created (or ready for user commit) before stopping for review.
