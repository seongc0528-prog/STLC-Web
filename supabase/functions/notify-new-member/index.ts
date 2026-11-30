// Supabase Edge Function: notify-new-member
//
// 새 가입자가 메일 인증을 마치면 DB 트리거(0019_notify_admins_new_member.sql)가
// { user_id } 로 부른다. 관리자 계정이 알림을 켠 기기에만 웹 푸시를 보낸다.
//
// JWT 검증 없이 배포한다(--no-verify-jwt). 대신 받은 user_id 를 그대로 믿지 않고
// DB 에서 직접 확인한다: 최근에 메일 인증을 마쳤고, 승인 대기 중이고, 아직 안 알린 회원.
// admin_notified_at 을 조건부로 채워 한 사람당 한 번만 보낸다.
//
// 시크릿: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (send-push 와 같은 키 쌍)

import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const ADMIN_MEMBERS_URL = "https://stlc-web-admin.vercel.app/members";
/** 이보다 오래전에 인증한 사람에 대한 호출은 무시한다 */
const FRESH_MINUTES = 30;

webpush.setVapidDetails(
  "mailto:admin@sydneythelordchurch.org",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  let userId: string | undefined;
  try {
    userId = (await req.json())?.user_id;
  } catch {
    // 아래에서 처리
  }
  if (typeof userId !== "string") return json({ error: "user_id required" }, 400);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // 1) 실제로 방금 메일 인증을 마친 사람인가
  const { data: authUser, error: authErr } = await admin.auth.admin.getUserById(userId);
  const confirmedAt = authUser?.user?.email_confirmed_at;
  if (authErr || !confirmedAt) return json({ skipped: "not confirmed" });
  if (Date.now() - new Date(confirmedAt).getTime() > FRESH_MINUTES * 60_000) {
    return json({ skipped: "stale" });
  }

  // 2) 승인 대기 중이고 아직 안 알렸으면 "알렸음"으로 표시 — 동시에 두 번 불려도 한 번만 통과한다
  const { data: claimed, error: claimErr } = await admin
    .from("profiles")
    .update({ admin_notified_at: new Date().toISOString() })
    .eq("id", userId)
    .eq("role", "member")
    .is("approved_at", null)
    .is("admin_notified_at", null)
    .select("name")
    .maybeSingle();
  if (claimErr) return json({ error: claimErr.message }, 500);
  if (!claimed) return json({ skipped: "already notified or not pending" });

  // 3) 관리자 기기들
  const { data: admins } = await admin.from("profiles").select("id").eq("role", "admin").eq("is_active", true);
  const adminIds = (admins ?? []).map((a) => a.id);
  if (adminIds.length === 0) return json({ sent: 0 });

  const { data: subs } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth_key")
    .in("user_id", adminIds);

  const payload = JSON.stringify({
    title: "새 가입 신청",
    body: `${claimed.name} 님이 메일 인증을 마치고 승인을 기다리고 있어요.`,
    url: ADMIN_MEMBERS_URL,
  });

  let sent = 0;
  const invalid: string[] = [];
  for (const sub of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
        payload,
      );
      sent++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) invalid.push(sub.id);
      console.error("push failed", status, err);
    }
  }
  if (invalid.length) await admin.from("push_subscriptions").delete().in("id", invalid);

  return json({ sent, removed: invalid.length });
});
