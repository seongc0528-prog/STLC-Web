// Calls the translation engine's sermon manuscript API (engine 0.5.0+):
//   PUT / GET / DELETE  <engine>/r/<room>/api/manuscript
// with a 60-second "manuscript" token (Authorization: Bearer). A PUT token also
// carries sha = SHA-256 of the exact body bytes. The engine keeps one manuscript
// per room and nothing is stored on this side.
//
// Plain Web APIs only, so the same file runs in the Edge Function (Deno) and in
// a local Node test against an engine on this PC.

import { bodySha, signEntryToken } from "../live-token/token.ts";

const MANUSCRIPT_TOKEN_TTL_S = 60;
const PUT_TIMEOUT_MS = 30_000;     // file reading + keyword extraction (2-3 s, up to 25 s) + warmup
const READ_TIMEOUT_MS = 10_000;

export type Upload =
  | { text: string; expires_at: string }
  | { file: { name: string; data: string }; expires_at: string };

export type Action = { action: "get" } | { action: "delete" } | ({ action: "put" } & Upload);

/** What the admin page gets: the engine's answer, or { error } in Korean, plus offline when unreachable. */
export type Result = Record<string, unknown> & { error?: string; offline?: boolean };

/** The request body from the admin page → an Action, or a Korean error. */
export function parseAction(body: unknown): Action | string {
  const b = (body ?? {}) as Record<string, unknown>;
  if (b.action === "get" || b.action === "delete") return { action: b.action };
  if (b.action !== "put") return "action은 get, put, delete 중 하나여야 합니다";
  if (typeof b.expires_at !== "string" || !b.expires_at) return "적용 기한이 없습니다";
  const hasText = typeof b.text === "string";
  const f = b.file as Record<string, unknown> | undefined;
  const hasFile = !!f && typeof f.name === "string" && typeof f.data === "string";
  if (hasText === hasFile) return "원고는 붙여넣은 글과 파일 중 하나만 보내야 합니다";
  return hasText
    ? { action: "put", text: b.text as string, expires_at: b.expires_at }
    : { action: "put", file: { name: f!.name as string, data: f!.data as string }, expires_at: b.expires_at };
}

export async function callManuscript(
  o: { engineUrl: string; engineId: string; room: string; key: CryptoKey; sub: string },
  a: Action,
): Promise<Result> {
  const url = `${o.engineUrl.replace(/\/$/, "")}/r/${o.room}/api/manuscript`;
  let method: string;
  let body: Uint8Array | undefined;
  if (a.action === "put") {
    const upload = "text" in a
      ? { text: a.text, expires_at: a.expires_at }
      : { file: a.file, expires_at: a.expires_at };
    method = "PUT";
    body = new TextEncoder().encode(JSON.stringify(upload));
  } else {
    method = a.action === "get" ? "GET" : "DELETE";
  }
  const token = await signEntryToken(o.key, {
    room: o.room, role: "manuscript", engine: o.engineId, sub: o.sub, dir: "ko-en",
    ttl: MANUSCRIPT_TOKEN_TTL_S, sha: body ? await bodySha(body) : undefined,
  });

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json; charset=utf-8" } : {}),
      },
      body,
      signal: AbortSignal.timeout(body ? PUT_TIMEOUT_MS : READ_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    return {
      offline: !timedOut,
      error: timedOut
        ? "번역 서버가 제때 답하지 않았습니다. 잠시 후 상태를 다시 확인하세요."
        : "번역 서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.",
    };
  }

  if (res.status === 404) {
    return { error: "번역 서버가 아직 원고 기능을 지원하지 않습니다(엔진 0.5.0 이상 필요)." };
  }
  const data = await res.json().catch(() => null) as Record<string, unknown> | null;
  if (res.ok && data) return data;
  const reason = typeof data?.error === "string" ? data.error : `번역 서버 오류 (${res.status})`;
  return { error: reason, status: res.status };
}
