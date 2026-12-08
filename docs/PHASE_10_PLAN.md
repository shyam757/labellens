# Phase 10 — Scientific, security, and reliability audit

Use this plan with [AGENTS.md](../AGENTS.md), the [phase prompt](BUILD_PROMPTS.md), and the current [handover](../HANDOVER.md). Work on Phase 10 until its checks are complete or a remaining check has a specific documented dependency. Phase 11 requires separate approval.

## Make the most of connected plugins

At the start of every phase, inventory connected plugins and map them to deliverables. Use each relevant plugin where it can improve the code, evidence, design, or verification. Combine complementary plugins when they cover different checks. Record which ones contributed, what they returned, and any access limits in the phase log.

| Plugin | Use in Phase 10 |
| --- | --- |
| Firecrawl | Read official ingredient assessments and regulatory texts. Use primary documents to confirm a claim's wording and scope. |
| Context7 and Supabase | Verify framework and database security guidance. Inspect the local policy tests before considering a hosted read-only check. |
| Computer Use | Exercise the local preview and error recovery where a browser connection is available. Use the local browser test harness if the connector cannot reach the preview. |
| CodeRabbit or GitHub | Use review findings when there is an authorized review target and a working connection. Check every finding against the source and tests before changing code. |

Use free tools and local test fixtures by default. Keep secrets, user media, and sensitive records local. Send only the minimum authorized data to connected services. Follow repository approval requirements for paid services, publishing, and external changes. Use the same plugin selection workflow for future phases, including design or publishing plugins when those phases call for them.

## Execute in this order

1. **Record the baseline.** Inspect the worktree and phase documents. Run Ruff, Pytest, frontend type-checking and tests, and capture package scanner results using `pip-audit` and `npm.cmd audit`. Check whether the local database fixture and preview are reachable.
2. **Audit scientific provenance.** Cross-check every curated claim's ingredient, source ID, status, route, limits, and review date. Inventory unique external citations and check their availability. Review high-impact claims against primary text, prioritizing numeric limits, absolute safety language, and context changes. Fix verifiable errors and mark unsupported statements for review while preserving their history. Record which sources were accessible and which claims still need full-text review.
3. **Debug controls and failure paths.** Trace request handling, body size limits, CORS, security headers, rate limits, citation checks, and account grants. Exercise existing defensive tests and add focused regressions for demonstrated defects. Verify safe failures when the backend, optional model, or database is unavailable. Keep public error messages clear and preserve input where practical.
4. **Fix supported dependency findings.** Select compatible patched versions when available, update the relevant lockfile, and rerun the affected flows. Record advisory and reachability evidence for any open dependency item.
5. **Verify and hand off.** Rerun the checks after changes. Document results and unresolved items in [development status](DEVELOPMENT_STATUS.md), [handover](../HANDOVER.md), and the README. Update decisions when architecture changes. Include exact commands and observed results. Recommend the Codex and Gemini models for Phase 11 and stop before starting it.
