// Entry tokens for the live translation engine (stlc-live.duckdns.org).
//
// A JWT signed with Ed25519 ("EdDSA"). The engine holds only the public key and
// checks it in Translator/auth.py `verify_token`. Uses Web Crypto only, so the
// same file runs in the Edge Function (Deno) and in a local Node test.

export type Role = "control" | "display";
export type Dir = "ko-en" | "en-ko";

const TOKEN_TTL_S = 600;

function b64u(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const enc = new TextEncoder();

/** pkcs8Base64: the body of the PKCS#8 PEM (base64 DER), or the whole PEM. */
export async function importPrivateKey(pkcs8Base64: string): Promise<CryptoKey> {
  const body = pkcs8Base64.replace(/-----[^-]+-----/g, "").replace(/\\n|\s/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return await crypto.subtle.importKey("pkcs8", der, { name: "Ed25519" }, false, ["sign"]);
}

export async function signEntryToken(
  key: CryptoKey,
  c: { room: string; role: Role; engine: string; sub: string; dir: Dir },
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(enc.encode(JSON.stringify({ alg: "EdDSA", typ: "JWT" })));
  const payload = b64u(enc.encode(JSON.stringify({
    room: c.room, role: c.role, eng: c.engine, sub: c.sub, org: null, dir: c.dir, dom: "church",
    iat: now, exp: now + TOKEN_TTL_S,
  })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key, enc.encode(`${header}.${payload}`)));
  return `${header}.${payload}.${b64u(sig)}`;
}

export function roomUrl(engineUrl: string, room: string, role: Role, token: string): string {
  return `${engineUrl.replace(/\/$/, "")}/r/${room}/${role}?t=${encodeURIComponent(token)}`;
}
