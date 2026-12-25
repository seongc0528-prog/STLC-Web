// Supabase Edge Function: catacomb
//
// Referee for the online game 카타콤. The room (roles, hands, deck) lives in
// game_secrets, which no browser can read. Browsers send one action and get back
// only the view that this member may see.
//   POST { action?: Action }  — caller must be an approved member
// → 200 { view, version, idle, rejected? }   no action = just read
//
// Deploy with --no-verify-jwt (the site uses a publishable key, which is not a JWT;
// the caller's own session is checked below):
//   npx supabase functions deploy catacomb --no-verify-jwt --use-api

import { createClient } from "jsr:@supabase/supabase-js@2";
import { apply, viewFor, type Action, type State } from "./rules.ts";

const ROOM = "catacomb";
const TRIES = 12; // eight people may sit down at once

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

const URL_ = Deno.env.get("SUPABASE_URL")!;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, options);

async function readRoom(): Promise<{ state: State; version: number; idle: number }> {
  const { data, error } = await admin.from("game_secrets").select("state, version, updated_at").eq("id", ROOM).single();
  if (error) throw error;
  return { state: data.state, version: data.version, idle: Math.max(0, Date.now() - Date.parse(data.updated_at)) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const caller = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, {
      ...options,
      global: { headers: { Authorization: authorization } },
    });
    const [{ data: userData, error: userError }, { data: isMember }] = await Promise.all([
      caller.auth.getUser(authorization.replace(/^Bearer\s+/i, "")),
      caller.rpc("is_member"),
    ]);
    if (userError || !userData.user) return json({ error: "unauthenticated" }, 401);
    if (isMember !== true) return json({ error: "forbidden" }, 403);
    const uid = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const action = body?.action as Action | undefined;
    let room = await readRoom();
    if (!action) return json({ view: viewFor(room.state, uid), version: room.version, idle: room.idle });

    // The name comes from the profile, never from the browser. It is only stored when sitting down.
    let name = "성도";
    if (action.type === "sit") {
      const { data } = await caller.from("profiles").select("name").eq("id", uid).maybeSingle();
      name = data?.name || name;
    }

    // If someone else saved in between, apply the same action to the newer room.
    for (let i = 0; i < TRIES; i++) {
      const next = apply(room.state, { uid, name }, action, room.idle);
      if (!next) return json({ view: viewFor(room.state, uid), version: room.version, idle: room.idle, rejected: true });
      const { data: version, error } = await admin.rpc("save_secret_room", {
        p_id: ROOM, p_version: room.version, p_state: next,
      });
      if (error) throw error;
      if (version !== null) return json({ view: viewFor(next, uid), version, idle: 0 });
      room = await readRoom();
    }
    return json({ view: viewFor(room.state, uid), version: room.version, idle: room.idle, rejected: true });
  } catch (err) {
    // Details go to the function log only.
    console.error(err);
    return json({ error: "server error" }, 500);
  }
});
