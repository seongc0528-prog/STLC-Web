// 서버·브라우저 어디서나 import 할 수 있게 서버 전용 코드(next/headers)와 분리해 둔다.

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
