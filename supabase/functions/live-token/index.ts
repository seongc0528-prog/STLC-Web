// Supabase Edge Function: live-token
//
// Hands out entry links to the live translation engine.
//   POST { role: "control", dir: "ko-en" | "en-ko" | "ko-bn" | "ko-to" }  — STLC_Admin, caller must be an admin
//   POST { role: "display" }                          — STLC_Web /live, anyone (no login)
// → 200 { url }            open/redirect to it (the token inside expires in 10 minutes)
//   200 { offline: true }  the engine server is not answering
//
// Nothing is stored anywhere — this only signs a short token.
//
// Deploy with --no-verify-jwt (the site uses a publishable key, which is not a JWT;
// control requests are checked below with the caller's own session):
//   npx supabase functions deploy live-token --no-verify-jwt --use-api
//
// Secrets:
//   ENGINE_TOKEN_PRIVATE_KEY  base64 DER body of Translator/keys/stlc_ed25519.pem (PKCS#8)
//   ENGINE_URL                optional, default https://stlc-live.duckdns.org
//   ENGINE_ID                 optional, default stlc-syd-1
//   LIVE_ROOM                 optional, default stlc

import { createClient } from "jsr:@supabase/supabase-js@2";
import { importPrivateKey, roomUrl, signEntryToken, type Dir } from "./token.ts";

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

async function engineUp(): Promise<boolean> {
  try {
    const res = await fetch(`${ENGINE_URL}/healthz`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return false;
    const h = await res.json();
    return h?.ok === true && h?.engine === ENGINE_ID;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const role = body?.role;

    if (role === "control") {
      const dir = body?.dir;
      if (dir !== "ko-en" && dir !== "en-ko" && dir !== "ko-bn" && dir !== "ko-to") {
        return json({ error: "dir must be ko-en, en-ko, ko-bn or ko-to" }, 400);
      }

      const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      });
      const { data: userData, error: userError } = await caller.auth.getUser();
      if (userError || !userData.user) return json({ error: "unauthenticated" }, 401);
      const { data: isAdmin } = await caller.rpc("is_admin");
      if (isAdmin !== true) return json({ error: "forbidden" }, 403);

      if (!(await engineUp())) return json({ offline: true });
      const token = await signEntryToken(await privateKey(), {
        room: ROOM, role: "control", engine: ENGINE_ID, sub: userData.user.id, dir: dir as Dir,
      });
      return json({ url: roomUrl(ENGINE_URL, ROOM, "control", token) });
    }

    if (role === "display") {
      if (!(await engineUp())) return json({ offline: true });
      // dir only matters when a token creates the room; display tokens just watch it.
      const token = await signEntryToken(await privateKey(), {
        room: ROOM, role: "display", engine: ENGINE_ID, sub: "public", dir: "ko-en",
      });
      return json({ url: roomUrl(ENGINE_URL, ROOM, "display", token) });
    }

    return json({ error: "role must be control or display" }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
