import { createClient } from "@supabase/supabase-js";
const enc = new TextEncoder();
const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
const from = (s) => new Uint8Array(Buffer.from(s, "base64url"));
const concat = (...xs) => {
  const out = new Uint8Array(xs.reduce((n, x) => n + x.length, 0));
  let offset = 0;
  for (const x of xs) {
    out.set(x, offset);
    offset += x.length;
  }
  return out;
};
const bytes = (s) => enc.encode(s);
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export function validEndpoint(s) {
  try {
    const u = new URL(s);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.hash &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|([a-z0-9-]+\.)?notify\.windows\.com)$/.test(
        u.hostname,
      ) &&
      u.pathname !== "/" &&
      s.length <= 2048
    );
  } catch {
    return false;
  }
}
async function hkdf(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, [
    "deriveBits",
  ]);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      key,
      length * 8,
    ),
  );
}
export async function encryptSignal(
  device,
  salt = crypto.getRandomValues(new Uint8Array(16)),
) {
  const client = from(device.p256dh),
    auth = from(device.auth_secret);
  if (client.length !== 65 || auth.length !== 16) throw Error("Invalid keys");
  const keys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const user = await crypto.subtle.importKey(
    "raw",
    client,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const pub = new Uint8Array(
    await crypto.subtle.exportKey("raw", keys.publicKey),
  );
  const secret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: user },
      keys.privateKey,
      256,
    ),
  );
  const ikm = await hkdf(
    secret,
    auth,
    concat(bytes("WebPush: info\0"), client, pub),
    32,
  );
  const cek = await hkdf(ikm, salt, bytes("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(ikm, salt, bytes("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, [
    "encrypt",
  ]);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      key,
      concat(bytes("{}"), new Uint8Array([2])),
    ),
  );
  return concat(salt, new Uint8Array([0, 0, 16, 0, 65]), pub, cipher);
}
export async function sendPush(device, cfg, fetcher = fetch) {
  if (!validEndpoint(device.endpoint)) return "expired";
  const jwk = JSON.parse(cfg.VAPID_PRIVATE_JWK);
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const jwt =
    b64(bytes(JSON.stringify({ typ: "JWT", alg: "ES256" }))) +
    "." +
    b64(
      bytes(
        JSON.stringify({
          aud: new URL(device.endpoint).origin,
          exp: Math.floor(Date.now() / 1000) + 3600,
          sub: cfg.VAPID_CONTACT,
        }),
      ),
    );
  const sig = b64(
    new Uint8Array(
      await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        key,
        bytes(jwt),
      ),
    ),
  );
  let body;
  try {
    body = await encryptSignal(device);
  } catch {
    return "expired";
  }
  const res = await fetcher(device.endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization:
        "vapid t=" + jwt + "." + sig + ", k=" + cfg.VAPID_PUBLIC_KEY,
      TTL: "3600",
      Urgency: "normal",
      Topic: "jogador",
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
    },
    body,
  });
  if (res.status === 404 || res.status === 410) return "expired";
  return res.ok ? "sent" : "retry";
}
export async function servePush(
  request,
  env,
  dbFactory = createClient,
  send = sendPush,
) {
  if (
    !env.VAPID_PUBLIC_KEY ||
    !env.VAPID_PRIVATE_JWK ||
    !env.VAPID_CONTACT ||
    !env.PUSH_CRON_SECRET ||
    !env.SUPABASE_SECRET_KEY
  )
    return json({ enabled: false }, request.method === "GET" ? 200 : 503);
  if (request.method === "GET")
    return json({ enabled: true, key: env.VAPID_PUBLIC_KEY });
  if (request.method !== "POST") return json({ error: "Método inválido" }, 405);
  if (request.headers.get("authorization") !== "Bearer " + env.PUSH_CRON_SECRET)
    return json({ error: "Não autorizado" }, 401);
  const db = dbFactory(
    "https://zierjtacgmampicregxt.supabase.co",
    env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await db.rpc("push_claim");
  if (error) return json({ error: "Fila indisponível" }, 503);
  let count = 0,
    failed = 0;
  await Promise.all(
    (data || []).map(async (d) => {
      let outcome = "retry";
      try {
        outcome = await send(d, env);
      } catch {}
      const result = await db.rpc("push_finish", {
        device_id: d.id,
        token: d.lease_id,
        claimed_generation: d.generation,
        outcome,
      });
      if (result.error) failed++;
      else count++;
    }),
  );
  return json({ processed: count, failed }, failed ? 503 : 200);
}
