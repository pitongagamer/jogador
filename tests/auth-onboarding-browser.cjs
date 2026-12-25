const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const uid = "aaaa1111-1111-4111-8111-111111111111";
const email = "fixture@example.invalid";
const password = "teste-local-123";
const calls = [];
const uploaded = [];
let profile = null;
const user = {
  id: uid,
  aud: "authenticated",
  role: "authenticated",
  email,
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-12-25T00:00:00Z",
};
const expires_at = Math.floor(Date.now() / 1000) + 7200;
const session = {
  access_token:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
    Buffer.from(
      JSON.stringify({
        sub: uid,
        role: "authenticated",
        exp: expires_at,
        iat: expires_at - 7200,
      }),
    ).toString("base64url") +
    ".fixture",
  refresh_token: "fixture",
  expires_at,
  expires_in: 7200,
  token_type: "bearer",
  user,
};
async function fakePage(browser, { limit = false, failPublic = false } = {}) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  let publicReads = 0;
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error("PAGE ERROR", e.message);
  });
  await page.routeWebSocket("wss://zierjtacgmampicregxt.supabase.co/**", (ws) =>
    ws.close(),
  );
  await page.route(
    "https://zierjtacgmampicregxt.supabase.co/**",
    async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        table = url.pathname.split("/").pop();
      const reply = (data, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
          },
          body: JSON.stringify(data),
        });
      if (req.method() === "OPTIONS") return reply({});
      if (url.pathname.includes("/auth/v1/signup")) {
        calls.push({ kind: "signup", email: req.postDataJSON().email });
        if (limit) {
          await new Promise((r) => setTimeout(r, 250));
          return reply(
            {
              code: "over_email_send_rate_limit",
              message: "email rate limit exceeded",
            },
            429,
          );
        }
        return reply({ user });
      }
      if (url.pathname.includes("/auth/v1/token")) {
        calls.push({ kind: "login", email: req.postDataJSON().email });
        return reply(session);
      }
      if (url.pathname.includes("/auth/v1/user")) return reply(user);
      if (
        url.pathname.includes("/storage/v1/object/") &&
        req.method() === "POST"
      ) {
        uploaded.push(url.pathname);
        return reply({ Key: url.pathname.split("/storage/v1/object/")[1] });
      }
      if (url.pathname.includes("/storage/v1/object/public/"))
        return route.fulfill({
          status: 200,
          contentType: "image/png",
          body: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM0cAAAAASUVORK5CYII=",
            "base64",
          ),
        });
      if (table === "my_plan") return reply("FREE");
      if (table === "profiles" && req.method() === "POST") {
        const raw = req.postDataJSON();
        profile = {
          ...(Array.isArray(raw) ? raw[0] : raw),
          games: 0,
          wins: 0,
          goals: 0,
          assists: 0,
          cards: 0,
          fair: 10,
          worth: 1000,
          following: 0,
          followers: 0,
        };
        return reply(null);
      }
      if (table === "player_directory") publicReads++;
      if (failPublic && table === "player_directory")
        return reply(
          { message: "mock public directory offline", code: "503" },
          503,
        );
      if (table === "player_directory") return reply(profile ? [profile] : []);
      return reply([]);
    },
  );
  return {
    page,
    errors,
    get publicReads() {
      return publicReads;
    },
  };
}
(async () => {
  const launch = {};
  if (process.env.JOGADOR_TEST_CHROMIUM)
    launch.executablePath = process.env.JOGADOR_TEST_CHROMIUM;
  if (process.env.JOGADOR_TEST_NO_SANDBOX === "1")
    launch.args = ["--no-sandbox"];
  const browser = await chromium.launch(launch);
  const root = process.env.JOGADOR_TEST_URL || "http://127.0.0.1:4173";
  try {
    const limited = await fakePage(browser, { limit: true, failPublic: true });
    const a = limited.page;
    await a.goto(root + "/cadastro");
    await a.getByRole("heading", { name: "Crie sua conta" }).waitFor();
    await a.locator('input[name="email"]').fill("FIXTURE@EXAMPLE.INVALID");
    await a.locator('input[name="password"]').fill(password);
    await a.getByRole("button", { name: "Mostrar senha" }).click();
    assert.equal(
      await a.locator('input[name="password"]').getAttribute("type"),
      "text",
    );
    await a.getByRole("button", { name: "Ocultar senha" }).click();
    await a.locator("main form").evaluate((form) => {
      form.requestSubmit();
      form.requestSubmit();
    });
    await a
      .getByRole("alert")
      .filter({ hasText: "O limite de envio de e-mails" })
      .waitFor();
    assert.equal(calls.filter((x) => x.kind === "signup").length, 1);
    assert.equal(
      limited.publicReads,
      0,
      "Login/cadastro não deve depender do diretório público",
    );
    assert.equal(calls[0].email, email);
    assert.equal(
      await a.getByRole("button", { name: "Cadastrar" }).isDisabled(),
      true,
    );
    await a.getByRole("button", { name: "Já tenho conta" }).click();
    await a.getByRole("heading", { name: "Entre no Jogador" }).waitFor();
    assert.equal(
      await a
        .locator("main")
        .getByRole("button", { name: "Entrar", exact: true })
        .isEnabled(),
      true,
    );
    assert.equal(
      await a.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    const expired = await fakePage(browser);
    await expired.page.goto(root + "/senha");
    await expired.page
      .getByRole("heading", { name: "Recuperar acesso" })
      .waitFor();
    await expired.page
      .getByRole("alert")
      .filter({ hasText: "O link de recuperação não está ativo" })
      .waitFor();
    const fresh = await fakePage(browser);
    const b = fresh.page;
    await b.goto(root + "/cadastro");
    await b.getByRole("heading", { name: "Crie sua conta" }).waitFor();
    await b.locator('input[name="email"]').fill(email);
    await b.locator('input[name="password"]').fill(password);
    await b.getByRole("button", { name: "Cadastrar" }).click();
    await b.getByRole("heading", { name: "Confira seu e-mail" }).waitFor();
    await b.getByRole("button", { name: "Entrar", exact: true }).click();
    assert.equal(await b.locator('input[name="email"]').inputValue(), email);
    await b.locator('input[name="password"]').fill(password);
    await b
      .locator("main")
      .getByRole("button", { name: "Entrar", exact: true })
      .click();
    await b.getByRole("heading", { name: "Complete seu perfil" }).waitFor();
    await b.locator('input[name="name"]').fill("Atleta Novo");
    await b.locator('input[name="username"]').fill("atleta_novo");
    await b.getByLabel("UF", { exact: true }).selectOption("SP");
    await b.getByLabel("Cidade", { exact: true }).fill("tatui");
    await b.locator('input[name="age"]').fill("24");
    await b.locator('input[name="height"]').fill("179");
    await b.locator('select[name="pos"]').selectOption("Meia");
    await b
      .locator("select")
      .filter({ has: b.locator('option[value="free"]') })
      .selectOption("free");
    assert.equal(
      await b.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await b.getByRole("button", { name: "Concluir cadastro" }).click();
    await b
      .getByRole("heading", { name: "Atleta Novo", exact: true })
      .waitFor();
    assert.equal(profile.username, "atleta_novo");
    assert.equal(profile.city, "Tatuí");
    assert.equal(profile.fee_cents, 0);
    assert.equal(uploaded.length, 1);
    assert.match(profile.photo, new RegExp("^" + uid + "/.*\\.jpeg$"));
    const existing = await fakePage(browser);
    await existing.page.goto(root + "/postar");
    await existing.page
      .getByRole("heading", { name: "Entre no Jogador" })
      .waitFor();
    await existing.page.locator('input[name="email"]').fill(email);
    await existing.page.locator('input[name="password"]').fill(password);
    await existing.page
      .locator("main")
      .getByRole("button", { name: "Entrar", exact: true })
      .click();
    await existing.page
      .getByRole("heading", { name: "Nova publicação" })
      .waitFor();
    assert.equal(new URL(existing.page.url()).pathname, "/postar");
    assert.equal(
      limited.errors.length +
        expired.errors.length +
        fresh.errors.length +
        existing.errors.length,
      0,
    );
    console.log(
      "OK: mocked rate limit with double submit, offline directory, expired reset link, signup confirmation, login, onboarding with default avatar and city, free fee, return to protected post form",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
