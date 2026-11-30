import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { memberStatus } from "@/lib/member";
import { AuthButtons } from "@/components/AuthButtons";

/** 성도 마당에 들어오려 했지만 아직 승인 전이거나 이용이 중지된 사람에게 보여 주는 안내. */
export default async function PendingPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/auth/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("name, role, is_active, approved_at")
    .eq("id", data.user.id)
    .maybeSingle();
  const status = memberStatus(profile);

  if (status === "member") {
    return (
      <Notice eyebrow="Welcome" title="승인이 완료되었어요">
        <p>이제 성도 마당의 모든 메뉴를 이용할 수 있습니다.</p>
        <Link href="/" className="btn btn-primary mt-8">
          홈으로
        </Link>
      </Notice>
    );
  }

  if (status === "suspended") {
    return (
      <Notice eyebrow="Account paused" title="이용이 중지된 계정입니다">
        <p>성도 마당을 이용하실 수 없는 상태예요. 교회 사무실에 문의해 주세요.</p>
        <Actions />
      </Notice>
    );
  }

  return (
    <Notice eyebrow="Waiting for approval" title="가입 승인을 기다리고 있어요">
      <p>
        {profile?.name ? `${profile.name} 님, ` : ""}가입해 주셔서 감사합니다.
        <br />
        교회 관리자가 성도임을 확인하고 승인하면 행사 사진·간증·자료실 같은 성도 마당이 열립니다.
      </p>
      <p className="mt-4 text-xs">승인이 늦어지면 교회 사무실이나 담당 교역자에게 말씀해 주세요.</p>
      <Actions />
    </Notice>
  );
}

function Notice({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="container-page py-20">
      <div className="card mx-auto max-w-md px-8 py-12 text-center text-sm leading-relaxed text-ink-muted">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="display mt-3 text-xl text-ink">{title}</h1>
        <div className="mt-5">{children}</div>
      </div>
    </main>
  );
}

function Actions() {
  return (
    <div className="mt-8 flex items-center justify-center gap-3">
      <Link href="/" className="btn btn-outline px-5 py-2">
        홈으로
      </Link>
      <AuthButtons />
    </div>
  );
}
