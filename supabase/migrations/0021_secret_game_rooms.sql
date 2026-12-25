-- ================================================================
-- 숨은 정보가 있는 온라인 게임방(카타콤).
--
-- game_rooms 는 성도 누구나 판을 읽으므로 비밀이 있는 게임에 쓸 수 없다.
--  · game_secrets : 판 전체. 브라우저는 아무도 읽지 못하고 Edge Function 만 다룬다
--  · game_signals : 성도에게 보이는 version 만. 바뀌면 각자 함수에 자기 판을 다시 묻는다
-- ================================================================

create table if not exists public.game_secrets (
  id text primary key,
  state jsonb not null,
  version integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.game_signals (
  id text primary key references public.game_secrets (id) on delete cascade,
  version integer not null default 0
);

alter table public.game_secrets enable row level security;
alter table public.game_signals enable row level security;

-- 정책이 없는 것에 더해 권한도 거둔다.
revoke all on public.game_secrets from public, anon, authenticated;
revoke all on public.game_signals from public, anon, authenticated;
grant select, insert, update, delete on public.game_secrets, public.game_signals to service_role;
grant select on public.game_signals to authenticated;

drop policy if exists "game_signals_select_member" on public.game_signals;
create policy "game_signals_select_member" on public.game_signals
  for select using (public.is_member());

insert into public.game_secrets (id, state)
values ('catacomb', '{"phase":"lobby","seats":[]}')
on conflict (id) do nothing;
insert into public.game_signals (id) values ('catacomb') on conflict (id) do nothing;

-- 저장하면 새 version, 그 사이 판이 바뀌었으면 null. 두 테이블을 한 번에 바꾼다.
create or replace function public.save_secret_room(p_id text, p_version integer, p_state jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  saved integer;
begin
  update public.game_secrets
  set state = p_state, version = version + 1, updated_at = now()
  where id = p_id and version = p_version
  returning version into saved;
  if saved is not null then
    update public.game_signals set version = saved where id = p_id;
  end if;
  return saved;
end;
$$;

revoke execute on function public.save_secret_room(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.save_secret_room(text, integer, jsonb) to service_role;

-- 실시간으로는 version 만 나간다. game_secrets 는 절대 넣지 않는다.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_signals'
  ) then
    alter publication supabase_realtime add table public.game_signals;
  end if;
end;
$$;
