-- Apply to the Supabase database that owns auth.users.
begin;

create table public.ingredient_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  avoid_ingredient_ids text[] not null,
  consent_version integer not null check (consent_version = 1),
  consented_at timestamptz not null default now(),
  check (cardinality(avoid_ingredient_ids) between 1 and 100),
  check (avoid_ingredient_ids::text ~ '^[{]ing_[a-z0-9_]{1,100}(,ing_[a-z0-9_]{1,100})*[}]$')
);

create table public.saved_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null check (char_length(trim(label)) between 1 and 100),
  analysis_request jsonb not null check (
    (jsonb_typeof(analysis_request) = 'object'
     and jsonb_typeof(analysis_request->'ingredients_text') = 'string'
     and char_length(trim(analysis_request->>'ingredients_text')) between 1 and 10000
     and jsonb_typeof(analysis_request->'product_context') = 'object'
     and octet_length(analysis_request::text) <= 50000) is true
  ),
  kb_version text not null check (char_length(kb_version) between 1 and 60),
  coverage jsonb not null check (jsonb_typeof(coverage) = 'object' and octet_length(coverage::text) <= 2000),
  bookmarked boolean not null default false,
  created_at timestamptz not null default now()
);
create index saved_analyses_owner_created_idx on public.saved_analyses
  (user_id, bookmarked desc, created_at desc, id desc);

alter table public.ingredient_preferences enable row level security;
alter table public.saved_analyses enable row level security;

create policy preferences_owner on public.ingredient_preferences for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy analyses_owner on public.saved_analyses for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.ingredient_preferences, public.saved_analyses from public, anon, authenticated;
grant select, delete on public.ingredient_preferences, public.saved_analyses to authenticated;
grant insert (avoid_ingredient_ids, consent_version), update (avoid_ingredient_ids, consent_version)
  on public.ingredient_preferences to authenticated;
grant insert (label, analysis_request, kb_version, coverage), update (bookmarked)
  on public.saved_analyses to authenticated;

create function public.export_labellens_data() returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select jsonb_build_object(
    'preferences', (select to_jsonb(p) - 'user_id' from public.ingredient_preferences p
                    where p.user_id = (select auth.uid())),
    'analyses', (select coalesce(jsonb_agg(to_jsonb(a) - 'user_id' order by a.created_at desc), '[]'::jsonb)
                 from public.saved_analyses a where a.user_id = (select auth.uid()))
  );
$$;

create function public.clear_labellens_data() returns void
language sql security invoker set search_path = ''
as $$
  delete from public.ingredient_preferences where user_id = (select auth.uid());
  delete from public.saved_analyses where user_id = (select auth.uid());
$$;

revoke all on function public.export_labellens_data(), public.clear_labellens_data()
  from public, anon, authenticated;
grant execute on function public.export_labellens_data(), public.clear_labellens_data()
  to authenticated;

commit;
