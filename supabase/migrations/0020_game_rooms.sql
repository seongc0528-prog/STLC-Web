-- ================================================================
-- 온라인 게임방. 게임마다 방 하나 = 한 줄이고, 판 전체를 state 에 담는다.
--
-- 규칙은 브라우저(src/lib/feast.ts)에서 계산하고, 여기서는
--  · 성도만 보고 쓸 수 있는지
--  · 내가 본 판이 최신인지(version) — 두 사람이 동시에 눌러도 하나만 반영된다
--  · 게임 중에 앉지 않은 사람이 판을 건드리지 않는지
-- 만 지킨다. 판에는 숨은 정보가 없어서 성도 누구나 읽어도 된다(관전).
-- ================================================================

create table if not exists public.game_rooms (
  id text primary key,
  state jsonb not null,
  version integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.game_rooms enable row level security;

drop policy if exists "game_rooms_select_member" on public.game_rooms;
create policy "game_rooms_select_member" on public.game_rooms
  for select using (public.is_member());
-- insert/update/delete 정책은 두지 않는다. 쓰기는 아래 함수로만.

insert into public.game_rooms (id, state)
values ('feast', '{"phase":"lobby","seats":[]}')
on conflict (id) do nothing;

-- 저장하면 새 version, 그 사이 판이 바뀌었으면 null.
create or replace function public.save_game_room(p_id text, p_version integer, p_state jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  room public.game_rooms;
begin
  if not public.is_member() then
    raise exception 'Members only';
  end if;
  if p_state is null or jsonb_typeof(p_state) <> 'object' or length(p_state::text) > 20000 then
    raise exception 'Invalid state';
  end if;

  select * into room from public.game_rooms where id = p_id for update;
  if not found then
    raise exception 'No such room';
  end if;
  if room.version <> p_version then
    return null;
  end if;

  -- 게임 중에는 앉은 사람만. 단 3분 넘게 멈춘 방은 누구나 비울 수 있다.
  if room.state->>'phase' = 'playing'
    and room.updated_at > now() - interval '3 minutes'
    and not exists (
      select 1 from jsonb_array_elements(room.state->'seats') s
      where s->>'uid' = auth.uid()::text
    ) then
    raise exception 'Not seated';
  end if;

  update public.game_rooms
  set state = p_state, version = room.version + 1, updated_at = now()
  where id = p_id;
  return room.version + 1;
end;
$$;

revoke execute on function public.save_game_room(text, integer, jsonb) from public, anon;
grant execute on function public.save_game_room(text, integer, jsonb) to authenticated;

-- 판이 바뀌면 접속한 사람들에게 바로 알린다.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_rooms'
  ) then
    alter publication supabase_realtime add table public.game_rooms;
  end if;
end;
$$;
