-- Run only on a disposable database with the Phase 7 migration applied.
begin;
insert into auth.users(id) values
  ('71220000-0000-4000-8000-000000000001'), ('71220000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '71220000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"71220000-0000-4000-8000-000000000001"}', true);
insert into public.ingredient_preferences(avoid_ingredient_ids, consent_version)
  values (array['ing_glycerin'],1);
insert into public.saved_analyses(label, analysis_request, kb_version, coverage)
  values ('Report A', '{"ingredients_text":"Glycerin","product_context":{}}', '0.5.1', '{}');
update public.saved_analyses set bookmarked = true where label = 'Report A';

select set_config('request.jwt.claim.sub', '71220000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"71220000-0000-4000-8000-000000000002"}', true);
do $$
begin
  if exists (select from public.saved_analyses) or exists (select from public.ingredient_preferences) then
    raise exception 'Cross-account read exposed data';
  end if;
  update public.saved_analyses set bookmarked = false;
  if found then raise exception 'Cross-account update changed a report'; end if;
  update public.ingredient_preferences set avoid_ingredient_ids = array['ing_aqua'];
  if found then raise exception 'Cross-account update changed preferences'; end if;
  delete from public.saved_analyses;
  if found then raise exception 'Cross-account delete removed a report'; end if;
  delete from public.ingredient_preferences;
  if found then raise exception 'Cross-account delete removed preferences'; end if;
  begin
    insert into public.ingredient_preferences(user_id, avoid_ingredient_ids, consent_version)
      values ('71220000-0000-4000-8000-000000000001', array['ing_aqua'], 1);
    raise exception 'Client supplied another account owner';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.ingredient_preferences(avoid_ingredient_ids, consent_version)
      values (array['ing_aqua'], 0);
    raise exception 'Preferences saved without consent';
  exception when check_violation then null;
  end;
  begin
    insert into public.ingredient_preferences(avoid_ingredient_ids, consent_version)
      values (array['ing_aqua,ing_glycerin'], 1);
    raise exception 'Invalid ingredient key accepted';
  exception when check_violation then null;
  end;
end
$$;

insert into public.saved_analyses(label, analysis_request, kb_version, coverage)
  values ('Report B', '{"ingredients_text":"Aqua","product_context":{}}', '0.5.1', '{}');
insert into public.ingredient_preferences(avoid_ingredient_ids, consent_version)
  values (array['ing_aqua'],1)
  on conflict(user_id) do update set avoid_ingredient_ids = excluded.avoid_ingredient_ids, consent_version = excluded.consent_version;
do $$
declare exported jsonb := public.export_labellens_data();
begin
  if jsonb_array_length(exported->'analyses') is distinct from 1
    or exported->'analyses'->0->>'label' is distinct from 'Report B'
    or exported->'preferences'->'avoid_ingredient_ids' is distinct from '["ing_aqua"]'::jsonb then
    raise exception 'Wrong rows exported';
  end if;
  perform public.clear_labellens_data();
  if exists (select from public.saved_analyses) or exists (select from public.ingredient_preferences) then
    raise exception 'Deletion left personal records';
  end if;
end
$$;

select set_config('request.jwt.claim.sub', '71220000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"71220000-0000-4000-8000-000000000001"}', true);
do $$
begin
  if not exists (select from public.saved_analyses where label = 'Report A' and bookmarked)
    or not exists (select from public.ingredient_preferences where avoid_ingredient_ids = array['ing_glycerin']) then
    raise exception 'Deleting B affected A';
  end if;
end
$$;

set local role anon;
do $$
begin
  begin
    perform 1 from public.saved_analyses;
    raise exception 'Guest could read saved reports';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.export_labellens_data();
    raise exception 'Guest could call personal export';
  exception when insufficient_privilege then null;
  end;
end
$$;
rollback;
