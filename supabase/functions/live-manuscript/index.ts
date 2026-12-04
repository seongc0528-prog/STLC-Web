// Supabase Edge Function: live-manuscript
//
// This week's sermon manuscript for the live translation engine (KO→EN only).
// STLC_Admin's live page calls it; the caller must be an admin.
//   POST { action: "get" }
//   POST { action: "put", text: "...", expires_at: "2026-12-06T23:59:59+11:00" }
//   POST { action: "put", file: { name: "1206 설교.hwp", data: "<base64>" }, expires_at: "..." }
//   POST { action: "delete" }
// → 200 with the engine's answer ({ ok, title, passage, cited, keywords, ... } / { ok, none })
//   200 { error, offline? }  the engine refused it or could not be reached (Korean, shown as is)
//   401 / 403               not signed in / not an admin
//
// The engine (Translator 0.5.0+) keeps one manuscript per room on its own disk and
// replaces it on every upload; nothing is stored in Supabase.
//
// Deploy like live-token (same secrets, same signing key):
//   npx supabase functions deploy live-manuscript --no-verify-jwt --use-api

import { createClient } from "jsr:@supabase/supabase-js@2";
import { importPrivateKey } from "../live-token/token.ts";
import { callManuscript, parseAction } from "./engine.ts";

const ENGINE_URL = Deno.env.get("ENGINE_URL") ?? "https://stlc-live.duckdns.org";
const ENGINE_ID = Deno.env.get("ENGINE_ID") ?? "stlc-syd-1";
const ROOM = Deno.env.get("LIVE_ROOM") ?? "stlc";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

let keyPromise: Promise<CryptoKey> | null = null;
function privateKey() {
  const raw = Deno.env.get("ENGINE_TOKEN_PRIVATE_KEY");
  if (!raw) throw new Error("ENGINE_TOKEN_PRIVATE_KEY is not set");
  keyPromise ??= importPrivateKey(raw);
  return keyPromise;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  try {
    const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: userData, error: userError } = await caller.auth.getUser();
    if (userError || !userData.user) return json({ error: "로그인이 필요합니다" }, 401);
    const { data: isAdmin } = await caller.rpc("is_admin");
    if (isAdmin !== true) return json({ error: "관리자만 쓸 수 있습니다" }, 403);

    const action = parseAction(await req.json().catch(() => null));
    if (typeof action === "string") return json({ error: action });

    const result = await callManuscript(
      { engineUrl: ENGINE_URL, engineId: ENGINE_ID, room: ROOM, key: await privateKey(), sub: userData.user.id },
      action,
    );
    return json(result);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
