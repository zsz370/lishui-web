-- Read-only preflight: run after ALL migrations (including account_data_purge). Never grants access or reads user rows.
begin;
set transaction read only;
do $$
declare target text; operation text; routine regprocedure;
begin
  foreach target in array array['public.itinerary_cards','public.guide_conversations','public.guide_turns'] loop
    if to_regclass(target) is null then raise exception 'Missing application table: %',target; end if;
    if not exists(select 1 from pg_class where oid=to_regclass(target) and relrowsecurity and relforcerowsecurity) then
      raise exception 'RLS must be enabled and forced: %',target;
    end if;
    foreach operation in array array['SELECT','INSERT','UPDATE'] loop
      if not has_table_privilege('authenticated',target,operation) then
        raise exception 'Missing explicit authenticated privilege: % %',target,operation;
      end if;
    end loop;
    foreach operation in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'] loop
      if has_table_privilege('anon',target,operation) then
        raise exception 'Anonymous table access must remain blocked: % %',target,operation;
      end if;
    end loop;
  end loop;
  if not has_table_privilege('authenticated','public.itinerary_cards','DELETE')
     or not has_table_privilege('authenticated','public.guide_conversations','DELETE') then
    raise exception 'Owner-scoped permanent deletion privilege is missing';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='itinerary_cards' and cmd='DELETE')
     or not exists(select 1 from pg_policies where schemaname='public' and tablename='guide_conversations' and cmd in ('DELETE','ALL')) then
    raise exception 'Owner-scoped permanent deletion policy is missing';
  end if;
  foreach routine in array array[
    'public.begin_guide_turn(uuid,uuid,jsonb,uuid)'::regprocedure,
    'public.finish_guide_turn(uuid,integer,text,jsonb,jsonb,text)'::regprocedure
  ] loop
    if not has_function_privilege('authenticated',routine,'EXECUTE') or has_function_privilege('anon',routine,'EXECUTE') then
      raise exception 'Conversation RPC privileges are incorrect: %',routine;
    end if;
    if exists(select 1 from pg_proc where oid=routine and prosecdef) then
      raise exception 'Conversation RPC must retain invoker RLS: %',routine;
    end if;
  end loop;
end $$;
rollback;
select 'PASS: authenticated grants, anonymous isolation, forced RLS and invoker RPC permissions' as verification;
