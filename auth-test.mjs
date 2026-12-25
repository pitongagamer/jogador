import assert from "node:assert/strict";
import {
  classifyAuthError,
  genericConfirmation,
  cooldownKey,
  normalizedEmail,
  readCooldown,
  saveCooldown,
  secondsLeft,
  safeReturnPath,
} from "./src/authPolicy.mjs";
assert.equal(
  classifyAuthError({ code: "over_email_send_rate_limit", status: 429 }).type,
  "email-limit",
);
assert.match(
  classifyAuthError({ message: "email rate limit exceeded" }).message,
  /limite de envio de e-mails/,
);
assert.equal(classifyAuthError({ status: 429 }).wait, 60);
assert.equal(
  classifyAuthError({ code: "user_already_exists" }).message,
  genericConfirmation,
);
assert.equal(
  classifyAuthError({ message: "User already registered" }).message,
  genericConfirmation,
);
assert.equal(
  classifyAuthError({ code: "email_not_confirmed" }).type,
  "unconfirmed",
);
assert.equal(classifyAuthError({ code: "captcha_failed" }).type, "captcha");
assert.equal(
  classifyAuthError({ code: "invalid_credentials" }).type,
  "invalid",
);
assert.equal(normalizedEmail("  EXAMPLE@EXAMPLE.COM  "), "example@example.com");
const store = new Map();
const storage = {
  getItem: (k) => store.get(k),
  setItem: (k, v) => store.set(k, v),
};
assert.equal(readCooldown(storage), 0);
assert.equal(saveCooldown(storage, 60, 1000), 61000);
assert.equal(secondsLeft(readCooldown(storage), 2000), 59);
assert.equal(saveCooldown(storage, 300, 2000), 302000);
assert.equal(saveCooldown(storage, 60, 3000), 302000);
assert.equal(secondsLeft(readCooldown(storage), 302000), 0);
assert.deepEqual([...store.keys()], [cooldownKey]);
console.log(
  "OK: mensagens Auth, cadastro duplicado neutro, cooldown e privacidade",
);

assert.equal(safeReturnPath("/jogadores?city=Tatui"), "/jogadores?city=Tatui");
assert.equal(safeReturnPath("/post/abc-123"), "/post/abc-123");
for (const target of [
  "https://evil.example/",
  "//evil.example/",
  "/\\evil.example",
  "/entrar?voltar=/postar",
  "/not-app",
  "/jogadores/../../evil",
])
  assert.equal(safeReturnPath(target), "/");
console.log("OK: retorno após login restrito às rotas internas");
