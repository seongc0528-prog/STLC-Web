import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { memberStatus } from "./member";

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
