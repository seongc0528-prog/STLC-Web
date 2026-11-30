import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

export type MemberStatus = "member" | "pending" | "suspended";

/**
 * 성도 = 관리자 승인(approved_at) + 활성(is_active). 관리자는 항상 성도.
 * DB 쪽 public.is_member() 와 같은 기준이다(0018_member_approval.sql).
 */
export function memberStatus(
  profile: { role: string; is_active: boolean; approved_at: string | null } | null,
): MemberStatus {
  if (profile?.role === "admin") return "member";
  if (!profile || !profile.is_active) return profile?.approved_at ? "suspended" : "pending";
  return profile.approved_at ? "member" : "pending";
}

/** 성도 마당 페이지용. 비로그인은 로그인 화면으로, 승인 전·이용 중지는 안내 화면으로 보낸다. */
export async function requireMember() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/auth/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active, approved_at")
    .eq("id", data.user.id)
    .maybeSingle();
  if (memberStatus(profile) !== "member") redirect("/auth/pending");

  return { supabase, user: data.user };
}
