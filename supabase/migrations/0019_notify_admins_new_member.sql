-- ================================================================
-- 새 가입자가 메일 인증을 마치면 관리자 기기로 푸시를 보낸다.
--
-- auth.users 에서 email_confirmed_at 이 채워지는 순간 Edge Function
-- notify-new-member 를 pg_net 으로 부른다(비동기라 가입·인증 자체를 늦추지 않는다).
--
-- 함수는 비밀값 없이 열려 있지만 받은 user_id 를 믿지 않는다 — DB 에서 직접
-- "방금 인증한 승인 대기 회원인지, 아직 안 알렸는지"를 확인하고, admin_notified_at 으로
-- 한 사람당 한 번만 보낸다. 누가 함수를 직접 불러도 할 수 있는 일은 그것뿐이다.
-- ================================================================

alter table public.profiles add column if not exists admin_notified_at timestamptz;

-- 이미 있는 회원에게는 알림이 갈 일이 없도록
update public.profiles set admin_notified_at = coalesce(approved_at, created_at)
  where admin_notified_at is null;

create or replace function public.notify_admins_of_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is not null
     and (tg_op = 'INSERT' or old.email_confirmed_at is null) then
    begin
      perform net.http_post(
        url := 'https://cqzbkravqkenpytjyajy.supabase.co/functions/v1/notify-new-member',
        headers := jsonb_build_object('Content-Type', 'application/json'),
        body := jsonb_build_object('user_id', new.id)
      );
    exception when others then
      -- 알림이 실패해도 가입·인증은 막지 않는다
      raise warning 'notify-new-member call failed: %', sqlerrm;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_confirmed on auth.users;
create trigger on_auth_user_email_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row execute function public.notify_admins_of_signup();
