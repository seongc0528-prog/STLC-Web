import type { createClient } from "./supabase/server";
import { memberStatus } from "./member";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** 조회수·댓글이 붙는 글 종류. DB 함수(increment_views, comment_count)의 kind 값과 같다. */
export type PostKind = "album" | "notice";

export const COMMENT_TABLES = {
  album: { table: "photo_comments", column: "album_id" },
  notice: { table: "notice_comments", column: "notice_id" },
} as const;

export type PostComment = {
  id: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
};

/** 상세 페이지에 붙는 작성자·댓글 정보.
 *  비로그인·승인 전은 댓글 개수만 받는다 — 성도 이름과 댓글 내용은 승인된 성도에게만 보인다. */
export type PostExtras =
  | { signedIn: false; commentCount: number; pending?: boolean }
  | { signedIn: true; userId: string; isAdmin: boolean; authorName: string; comments: PostComment[] };

export async function loadPostExtras(
  supabase: ServerClient,
  kind: PostKind,
  targetId: string,
  postAuthorId: string | null,
): Promise<PostExtras> {
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  const countOnly = async (pending: boolean) => {
    const { data } = await supabase.rpc("comment_count", { kind, target: targetId });
    return { signedIn: false as const, commentCount: typeof data === "number" ? data : 0, pending };
  };
  if (!user) return countOnly(false);

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active, approved_at")
    .eq("id", user.id)
    .maybeSingle();
  if (memberStatus(profile) !== "member") return countOnly(true);

  const { table, column } = COMMENT_TABLES[kind];
  const { data: rows } = await supabase
    .from(table)
    .select("id, author_id, content, created_at")
    .eq(column, targetId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  const comments = rows ?? [];

  const ids = [...new Set([postAuthorId, ...comments.map((c) => c.author_id)].filter(Boolean))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const { data } = await supabase.rpc("author_names", { ids });
    for (const row of (data ?? []) as { id: string; name: string }[]) names.set(row.id, row.name);
  }

  return {
    signedIn: true,
    userId: user.id,
    isAdmin: profile?.role === "admin",
    // 이관된 공지는 author_id 가 비어 있다 — 관리자 앱에서 올린 글이다.
    authorName: postAuthorId ? (names.get(postAuthorId) ?? "성도") : "관리자",
    comments: comments.map((c) => ({
      id: c.id,
      authorId: c.author_id,
      authorName: names.get(c.author_id) ?? "성도",
      content: c.content,
      createdAt: c.created_at,
    })),
  };
}
