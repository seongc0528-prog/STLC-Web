-- ================================================================
-- 회원 승인제.
--
-- 지금까지는 이메일 인증만 하면 누구나 성도 마당(행사 사진·간증·자료 등)을 볼 수 있었다.
-- 이제 가입하면 "승인 대기"로 두고, 관리자가 승인해야 열린다.
-- 관리자가 is_active 를 끄면(이용 중지) 실제로 막힌다 — 전에는 끄더라도 효과가 없었다.
--
-- 성도 = 승인됨(approved_at 있음) + 활성(is_active). 관리자는 항상 성도로 본다.
-- "로그인했는가(auth.role() = 'authenticated')"만 보던 정책을 모두 public.is_member() 로 바꾼다.
-- ================================================================

alter table public.profiles add column if not exists approved_at timestamptz;

-- 이미 가입한 사람은 모두 승인된 것으로 둔다 — 적용하는 순간 기존 성도가 막히지 않게.
update public.profiles set approved_at = created_at where approved_at is null;

create or replace function public.is_member()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.is_active
      and p.approved_at is not null
  ) or public.is_admin();
$$;

revoke execute on function public.is_member() from public;
grant execute on function public.is_member() to anon, authenticated;

-- 본인이 자기 승인을 켜지 못하게 — role·is_active 와 함께 approved_at 도 관리자만 바꾼다.
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role <> old.role
      or new.is_active <> old.is_active
      or new.approved_at is distinct from old.approved_at then
      raise exception 'Only admins can change role, is_active or approved_at';
    end if;
  end if;
  return new;
end;
$$;

-- ── 읽기: 로그인 → 성도 ─────────────────────────────────────

drop policy if exists "photo_albums_select_authenticated" on public.photo_albums;
create policy "photo_albums_select_member" on public.photo_albums
  for select using (public.is_member() and (is_active or public.is_admin() or author_id = auth.uid()));

drop policy if exists "photo_items_select_authenticated" on public.photo_items;
create policy "photo_items_select_member" on public.photo_items
  for select using (
    public.is_member()
    and exists (select 1 from public.photo_albums a where a.id = album_id)
  );

drop policy if exists "photo_comments_select_authenticated" on public.photo_comments;
create policy "photo_comments_select_member" on public.photo_comments
  for select using (public.is_member());

drop policy if exists "notice_comments_select_authenticated" on public.notice_comments;
create policy "notice_comments_select_member" on public.notice_comments
  for select using (public.is_member());

drop policy if exists "testimonies_select_authenticated" on public.testimonies;
create policy "testimonies_select_member" on public.testimonies
  for select using (public.is_member() and (is_active or public.is_admin() or author_id = auth.uid()));

drop policy if exists "mission_news_select_authenticated" on public.mission_news;
create policy "mission_news_select_member" on public.mission_news
  for select using (public.is_member() and (is_active or public.is_admin()));

drop policy if exists "resources_select_authenticated" on public.resources;
create policy "resources_select_member" on public.resources
  for select using (public.is_member() and (is_active or public.is_admin()));

drop policy if exists "education_materials_select_authenticated" on public.education_materials;
create policy "education_materials_select_member" on public.education_materials
  for select using (public.is_member() and (is_active or public.is_admin()));

-- ── 쓰기: 본인 글이면서 성도여야 ────────────────────────────

drop policy if exists "photo_albums_insert_own" on public.photo_albums;
create policy "photo_albums_insert_own" on public.photo_albums
  for insert with check (author_id = auth.uid() and public.is_member());

drop policy if exists "photo_comments_insert_own" on public.photo_comments;
create policy "photo_comments_insert_own" on public.photo_comments
  for insert with check (author_id = auth.uid() and public.is_member());

drop policy if exists "notice_comments_insert_own" on public.notice_comments;
create policy "notice_comments_insert_own" on public.notice_comments
  for insert with check (author_id = auth.uid() and public.is_member());

drop policy if exists "testimonies_insert_own" on public.testimonies;
create policy "testimonies_insert_own" on public.testimonies
  for insert with check (author_id = auth.uid() and public.is_member());

-- ── 파일 저장소 ────────────────────────────────────────────
-- 버킷이 public 이라 정확한 파일 주소로는 여전히 열린다(0012 주석 참고). 목록·올리기는 성도만.

drop policy if exists "member_uploads_select_authenticated" on storage.objects;
create policy "member_uploads_select_member" on storage.objects
  for select using (bucket_id = 'member-uploads' and public.is_member());

drop policy if exists "admin_only_uploads_select_authenticated" on storage.objects;
create policy "admin_only_uploads_select_member" on storage.objects
  for select using (bucket_id = 'admin-only-uploads' and public.is_member());

drop policy if exists "member_uploads_insert_own_or_admin" on storage.objects;
create policy "member_uploads_insert_own_or_admin" on storage.objects
  for insert with check (
    bucket_id = 'member-uploads'
    and (public.is_admin() or ((storage.foldername(name))[1] = auth.uid()::text and public.is_member()))
  );

-- ── 작성자 이름 ────────────────────────────────────────────
-- 성도 이름은 성도끼리만.

create or replace function public.author_names(ids uuid[])
returns table (id uuid, name text)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, case when p.role = 'admin' then '관리자' else p.name end
  from public.profiles p
  where public.is_member() and p.id = any(ids);
$$;
