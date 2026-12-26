import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { servePush, sendPush, validEndpoint } from "./server/push.mjs";
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;grant usage on schema auth to authenticated;
create schema jogador;create table public.profiles(id uuid primary key);create table public.notifications(target uuid not null); `);
await db.exec(fs.readFileSync("supabase/008_push_notifications.sql", "utf8"));
const one = crypto.randomUUID(),
  two = crypto.randomUUID(),
  endpoint = "https://fcm.googleapis.com/fcm/send/abc",
  pk = "A".repeat(87),
  auth = "B".repeat(22);
const sql = async (q, p = []) => (await db.query(q, p)).rows;
const login = async (id) =>
  db.exec("reset role;set app.uid='" + id + "';set role authenticated");
await sql("insert into profiles values($1),($2)", [one, two]);
await login(one);
assert.equal(
  (
    await sql("select push_device('register',$1,$2,$3) as ok", [
      endpoint,
      pk,
      auth,
    ])
  )[0].ok,
  true,
);
await assert.rejects(
  sql("select push_device('register','https://evil.test/a',$1,$2)", [pk, auth]),
);
await assert.rejects(sql("select * from jogador.push_devices"));
await assert.rejects(sql("select * from push_claim()"));
await login(two);
assert.equal(
  (await sql("select push_device('check',$1) as ok", [endpoint]))[0].ok,
  false,
);
await assert.rejects(
  sql("select push_device('register',$1,$2,$3)", [
    endpoint,
    "C".repeat(87),
    auth,
  ]),
);
await sql("select push_device('remove',$1)", [endpoint]);
await db.exec("reset role");
await sql("insert into notifications values($1),($1),($2)", [one, two]);
await db.exec("set role service_role");
const [item] = await sql("select * from push_claim()");
assert.equal(item.endpoint, endpoint);
assert.equal((await sql("select * from push_claim()")).length, 0);
await db.exec("reset role");
await sql("insert into notifications values($1)", [one]);
await db.exec("set role service_role");
await sql("select push_finish($1,$2,$3,'sent')", [
  item.id,
  item.lease_id,
  item.generation,
]);
const [next] = await sql("select * from push_claim()");
assert.equal(next.id, item.id);
await sql("select push_finish($1,$2,$3,'retry')", [
  next.id,
  next.lease_id,
  next.generation,
]);
assert.equal((await sql("select * from push_claim()")).length, 0);
await login(one);
await sql("select push_device('remove',$1)", [endpoint]);
await db.exec("reset role");
assert.equal((await sql("select * from jogador.push_devices")).length, 0);
assert.equal(validEndpoint("https://fcm.googleapis.com.evil.test/a"), false);
assert.equal(validEndpoint("https://web.push.apple.com/Qa"), true);
const keypair = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
);
const jwk = await crypto.subtle.exportKey("jwk", keypair.privateKey);
const client = await crypto.subtle.generateKey(
  { name: "ECDH", namedCurve: "P-256" },
  true,
  ["deriveBits"],
);
const bytes = await crypto.subtle.exportKey("raw", client.publicKey);
const b64 = (x) => Buffer.from(x).toString("base64url");
const env = {
  VAPID_PRIVATE_JWK: JSON.stringify(jwk),
  VAPID_PUBLIC_KEY: b64(
    await crypto.subtle.exportKey("raw", keypair.publicKey),
  ),
  VAPID_CONTACT: "mailto:owner@example.test",
  PUSH_CRON_SECRET: "fixture",
  SUPABASE_SECRET_KEY: "fixture",
};
const device = {
  endpoint,
  p256dh: b64(bytes),
  auth_secret: b64(crypto.getRandomValues(new Uint8Array(16))),
  id: "a",
  lease_id: "b",
  generation: 1,
};
let body;
assert.equal(
  await sendPush(device, env, async (url, opt) => {
    assert.equal(url, endpoint);
    assert.match(opt.headers.Authorization, /^vapid t=/);
    assert.equal(opt.redirect, "error");
    assert.equal(opt.headers["Content-Encoding"], "aes128gcm");
    body = new Uint8Array(opt.body);
    return { ok: true, status: 201 };
  }),
  "sent",
);
assert.equal(body[20], 65);
assert.equal(
  await sendPush(device, env, async () => ({ status: 410 })),
  "expired",
);
const get = await servePush(new Request("https://app.test/api/push"), env);
assert.deepEqual(await get.json(), {
  enabled: true,
  key: env.VAPID_PUBLIC_KEY,
});
assert.equal(
  (
    await servePush(
      new Request("https://app.test/api/push", { method: "POST" }),
      env,
    )
  ).status,
  401,
);
let finished;
const rest = () => ({
  rpc: async (op, args) =>
    op === "push_claim" ? { data: [device] } : ((finished = args), {}),
});
const result = await servePush(
  new Request("https://app.test/api/push", {
    method: "POST",
    headers: { authorization: "Bearer fixture" },
  }),
  env,
  rest,
  async () => "sent",
);
assert.equal(result.status, 200);
assert.equal(finished.outcome, "sent");
console.log(
  "OK: push auth, RLS, opt-in, queue deduplication/lease/retry, VAPID delivery mocked; no push sent",
);
await db.close();
