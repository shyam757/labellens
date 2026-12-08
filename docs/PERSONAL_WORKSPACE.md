# Comparing products and saving analyses

Open **Compare** to enter two labels and set each product’s category, form, and application. The comparison uses the same ingredient resolver as the analyzer. It displays shared reviewed ingredients and functions, evidence coverage for each selected use, and unresolved entries. If you confirm an ambiguous name in the analyzer, **Use latest analysis for Product A** carries that confirmation into the comparison.

Comparison and analysis run as a guest. For an optional account, **Your workspace** keeps analyses that the user chooses to save. The saved row contains the label, original analysis request, knowledge base version and coverage counts. **Analyze again** uses the current evidence library. Bookmarks put selected reports first.

The preference workspace stores only reviewed ingredient IDs and records consent. Match flags appear for confirmed ingredient identities. Export downloads the preferences and all saved analyses as JSON. **Permanently delete data** clears the workspace's reports, bookmarks and preferences in one transaction. The Supabase Auth account remains available for signing in.

## Enable account features

1. Use a local Supabase stack or an existing project. Apply `backend/migrations/002_personal_workspace.sql` once to its database. It references the project’s `auth.users` table and grants account access to the authenticated role under row policies. [Supabase local development](https://supabase.com/docs/guides/local-development/cli/getting-started) · [Row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
2. Configure email/password sign-in and allow your frontend origin as a redirect URL. If the project requires confirmation, the user follows the email link before signing in. [Password sign-in](https://supabase.com/docs/guides/auth/passwords)
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env`, then restart Vite. Use a publishable or legacy anon key for the browser. Keep database passwords and service-role keys out of frontend configuration.

The Supabase browser client loads only when configured. The FastAPI server supplies reviewed ingredient names and performs anonymous analysis. It receives the labels being analyzed and the context chosen for them. The browser matches account preferences against the comparison results after loading them from the account.

## Reproduce the permission checks

From the repository root in PowerShell:

```powershell
npm.cmd install --prefix tmp/phase7-check --no-save --no-package-lock @electric-sql/pglite
$env:NODE_PATH = (Resolve-Path tmp/phase7-check/node_modules).Path
node backend/tests/check_personal_workspace.cjs
```

The runner opens a disposable PostgreSQL instance and substitutes the Supabase roles and token subject. It applies the actual migration, then tests cross-account reads and writes, guest denial, consent, export, and permanent deletion. The browser tests cover the guest comparison and consent flow.
