-- Separate from itinerary cards. Owners can recover archived conversations; no anonymous access.
begin;
create table public.guide_conversations (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz,
  unique(id,user_id)
);
create table public.guide_turns (
  id uuid primary key, conversation_id uuid not null, user_id uuid not null,
  sequence integer not null check(sequence between 1 and 200), attempt integer not null default 1 check(attempt between 1 and 20), claim uuid not null,
  status text not null check(status in ('pending','complete','failed','cancelled')),
  input jsonb not null check(jsonb_typeof(input)='object' and octet_length(input::text)<=24000),
  reply jsonb, state_after jsonb, signature text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(conversation_id,user_id) references public.guide_conversations(id,user_id) on delete cascade,
  unique(conversation_id,sequence),
  check(reply is null or (jsonb_typeof(reply)='object' and octet_length(reply::text)<=160000)),
  check(state_after is null or (jsonb_typeof(state_after)='object' and octet_length(state_after::text)<=12000)),
  check(signature is null or signature ~ '^[a-f0-9]{64}$')
);
create index guide_conversations_owner_recent on public.guide_conversations(user_id,updated_at desc);
create index guide_turns_owner_recent on public.guide_turns(user_id,conversation_id,sequence desc);
alter table public.guide_conversations enable row level security;
alter table public.guide_conversations force row level security;
alter table public.guide_turns enable row level security;
alter table public.guide_turns force row level security;
revoke all on public.guide_conversations,public.guide_turns from anon;
grant select,insert,update on public.guide_conversations,public.guide_turns to authenticated;
create policy guide_conversations_owner on public.guide_conversations for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy guide_turns_owner on public.guide_turns for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
create function public.guard_guide_conversation() returns trigger language plpgsql set search_path='' as $$
begin
  if TG_OP='INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
    if (select count(*) from public.guide_conversations where user_id=new.user_id)>=50 then raise exception 'conversation limit reached' using errcode='23514'; end if;
  elsif new.id<>old.id or new.user_id<>old.user_id or new.created_at<>old.created_at then
    raise exception 'immutable conversation ownership' using errcode='23514';
  end if;
  new.updated_at=clock_timestamp(); return new;
end $$;
create trigger guard_guide_conversation before insert or update on public.guide_conversations for each row execute function public.guard_guide_conversation();
create function public.guard_guide_turn() returns trigger language plpgsql set search_path='' as $$
begin
  if TG_OP='UPDATE' and (new.id<>old.id or new.user_id<>old.user_id or new.conversation_id<>old.conversation_id or new.sequence<>old.sequence or new.input<>old.input or new.created_at<>old.created_at) then
    raise exception 'immutable turn identity' using errcode='23514';
  end if;
  new.updated_at=clock_timestamp(); return new;
end $$;
create trigger guard_guide_turn before update on public.guide_turns for each row execute function public.guard_guide_turn();
-- Invoker functions retain RLS. Row locking prevents two devices from appending the same sequence.
create function public.begin_guide_turn(p_conversation uuid,p_turn uuid,p_input jsonb,p_claim uuid) returns setof public.guide_turns
language plpgsql security invoker set search_path='' as $$
declare existing public.guide_turns; next_sequence integer;
begin
  perform 1 from public.guide_conversations where id=p_conversation and user_id=auth.uid() and archived_at is null for update;
  if not found then raise exception 'conversation not found' using errcode='P0002'; end if;
  select * into existing from public.guide_turns where id=p_turn and conversation_id=p_conversation and user_id=auth.uid();
  if found then
    if existing.input<>p_input then raise exception 'turn input conflict' using errcode='23514'; end if;
    if existing.status='complete' or (existing.status='pending' and existing.updated_at>now()-interval '110 seconds') then return next existing; return; end if;
    if exists(select 1 from public.guide_turns where conversation_id=p_conversation and sequence>existing.sequence) then raise exception 'turn revision conflict' using errcode='23514'; end if;
    return query update public.guide_turns set status='pending',attempt=attempt+1,claim=p_claim,reply=null,state_after=null,signature=null where id=p_turn returning *; return;
  end if;
  if exists(select 1 from public.guide_turns where conversation_id=p_conversation and status='pending' and updated_at>now()-interval '110 seconds') then raise exception 'conversation busy' using errcode='23514'; end if;
  update public.guide_turns set status='failed' where conversation_id=p_conversation and status='pending';
  select coalesce(max(sequence),0)+1 into next_sequence from public.guide_turns where conversation_id=p_conversation;
  return query insert into public.guide_turns(id,conversation_id,user_id,sequence,status,input,claim) values(p_turn,p_conversation,auth.uid(),next_sequence,'pending',p_input,p_claim) returning *;
end $$;
create function public.finish_guide_turn(p_turn uuid,p_attempt integer,p_status text,p_reply jsonb,p_state jsonb,p_signature text) returns setof public.guide_turns
language plpgsql security invoker set search_path='' as $$
begin
  if p_status not in ('complete','failed','cancelled') then raise exception 'invalid status' using errcode='23514'; end if;
  return query update public.guide_turns t set status=p_status,reply=p_reply,state_after=p_state,signature=p_signature
    where t.id=p_turn and t.user_id=auth.uid() and t.attempt=p_attempt and t.status='pending'
    and exists(select 1 from public.guide_conversations c where c.id=t.conversation_id and c.archived_at is null) returning t.*;
  update public.guide_conversations set updated_at=clock_timestamp() where id=(select conversation_id from public.guide_turns where id=p_turn and user_id=auth.uid());
end $$;
revoke all on function public.begin_guide_turn(uuid,uuid,jsonb,uuid),public.finish_guide_turn(uuid,integer,text,jsonb,jsonb,text) from public,anon;
grant execute on function public.begin_guide_turn(uuid,uuid,jsonb,uuid),public.finish_guide_turn(uuid,integer,text,jsonb,jsonb,text) to authenticated;
notify pgrst,'reload schema';
commit;
