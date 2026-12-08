const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

async function checkPolicies() {
  const db = await PGlite.create();
  try {
    // Match the roles and token subject that Supabase presents to PostgreSQL.
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema auth to anon, authenticated;
    `);
    await db.exec(readFileSync(join(__dirname, '../migrations/002_personal_workspace.sql'), 'utf8'));
    await db.exec(readFileSync(join(__dirname, 'personal_workspace.sql'), 'utf8'));
    console.log('Passed account isolation, guest denial, consent, export and permanent deletion checks.');
  } finally {
    await db.close();
  }
}

checkPolicies().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
