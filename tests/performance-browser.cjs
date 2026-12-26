const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const uid = "11111111-1111-4111-8111-111111111111";
const athlete = "22222222-2222-4222-8222-222222222222";
const postId = "33333333-3333-4333-8333-333333333333";
const base = {
  age: 25,
  height: 180,
  city: "Tatuí",
  uf: "SP",
  sport: "Futebol",
  pos: "Meia",
  secondary: [],
  dominant: "Direito",
  availability: "Disponível",
  fee_cents: 0,
  games: 2,
  wins: 1,
  goals: 2,
  assists: 1,
  cards: 0,
  fair: 10,
  following: 0,
  followers: 0,
  worth: 1200,
  market_unlocked: true,
};
const athletes = [
  { ...base, id: uid, name: "Capitão Teste", username: "capitao" },
  { ...base, id: athlete, name: "Atleta Teste", username: "atleta" },
];
const posts = [
  {
    id: postId,
    actor: athlete,
    media: athlete + "/image.png",
    video: false,
    slides: [],
    design: {},
    caption: "Lance de teste",
    created: "2026-12-24T20:00:00Z",
    post_likes: [],
    post_comments: [],
  },
];
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM0cAAAAASUVORK5CYII=",
  "base64",
);
function session() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return {
    access_token:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
      Buffer.from(
        JSON.stringify({ sub: uid, role: "authenticated", exp }),
      ).toString("base64url") +
      ".fixture",
    refresh_token: "fixture",
    expires_at: exp,
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: uid,
      role: "authenticated",
      aud: "authenticated",
      email: "fixture@example.invalid",
      app_metadata: {},
      user_metadata: {},
    },
  };
}
async function mockPage(browser, logged = false) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: "block",
  });
  const assets = new Set(),
    reads = {},
    queries = [],
    errors = [];
  const failed = { feed: !logged, media: !logged };
  const saves = [];
  page.on("request", (r) => {
    if (r.resourceType() === "script") assets.add(new URL(r.url()).pathname);
  });
  page.on("pageerror", (e) => errors.push(e.message));
  if (logged) {
    await page.addInitScript(
      (s) =>
        localStorage.setItem(
          "sb-zierjtacgmampicregxt-auth-token",
          JSON.stringify(s),
        ),
      session(),
    );
  }
  await page.routeWebSocket("wss://zierjtacgmampicregxt.supabase.co/**", (ws) =>
    ws.close(),
  );
  await page.route(
    "https://zierjtacgmampicregxt.supabase.co/**",
    async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        table = url.pathname.split("/").pop(),
        method = req.method();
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
      if (method === "OPTIONS") return reply({});
      if (url.pathname.includes("/auth/v1/user")) return reply(session().user);
      if (url.pathname.includes("/storage/v1/object/public/"))
        return route.fulfill({
          status: 200,
          contentType: "image/png",
          body: png,
        });
      if (method === "GET") {
        reads[table] = (reads[table] || 0) + 1;
        queries.push(url.pathname + url.search);
      }
      if (table === "player_directory") return reply(athletes);
      if (table === "my_plan") return reply("FREE");
      if (table === "saves") {
        if (method === "POST") {
          saves.push(req.postDataJSON());
          return reply(null);
        }
        if (method === "DELETE") {
          saves.length = 0;
          return reply(null);
        }
        await new Promise((r) => setTimeout(r, 250));
        return reply(saves);
      }
      if (table === "market_value_history")
        return reply([
          { player: athlete, delta: 200, created: "2026-12-24T20:00:00Z" },
        ]);
      if (table === "posts") {
        if (method === "HEAD") return reply(null);
        const isMedia = url.searchParams.has("actor");
        if (isMedia && failed.media) {
          failed.media = false;
          return reply({ message: "fixture outage" }, 400);
        }
        if (!isMedia && failed.feed) {
          failed.feed = false;
          return reply({ message: "fixture outage" }, 400);
        }
        return reply(
          posts.filter(
            (p) =>
              !isMedia || url.searchParams.get("actor") === "eq." + p.actor,
          ),
        );
      }
      if (table === "post_likes" && method === "POST") {
        posts[0].post_likes.push({
          actor: uid,
          kind: req.postDataJSON().kind || "heart",
        });
        return reply(null);
      }
      if (table === "post_likes" && method === "PATCH") {
        const row = posts[0].post_likes.find((r) => r.actor === uid);
        if (row) row.kind = req.postDataJSON().kind;
        return reply(null);
      }
      if (table === "post_likes" && method === "DELETE") {
        posts[0].post_likes = [];
        return reply(null);
      }
      return reply([]);
    },
  );
  return { page, assets, reads, queries, errors };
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
    const g = await mockPage(browser);
    const p = g.page;
    await p.goto(root + "/");

    await p
      .getByRole("alert")
      .filter({ hasText: "Não foi possível carregar as publicações" })
      .waitFor();
    assert.equal(await p.getByText("O primeiro lance é seu").count(), 0);
    await p.getByRole("button", { name: "Tentar novamente" }).click();
    await p.getByText("Lance de teste", { exact: true }).waitFor();
    assert.equal(
      [...g.assets].some((u) => /MarketChart|profileValidation/.test(u)),
      false,
    );
    await p
      .getByRole("navigation")
      .getByRole("link", { name: "Jogadores" })
      .click();
    await p.getByRole("heading", { name: "Jogadores", exact: true }).waitFor();
    await p
      .locator(".directoryPlayer")
      .filter({ hasText: "Atleta Teste" })
      .getByRole("link", { name: "Ver ficha" })
      .click();
    await p
      .getByRole("heading", { name: "Atleta Teste", exact: true })
      .waitFor();
    await p.locator(".recharts-surface").first().waitFor();
    assert([...g.assets].some((u) => /MarketChart/.test(u)));
    assert.equal(
      g.queries.filter((q) => q.includes("/posts?") && q.includes("actor=eq."))
        .length,
      0,
    );
    assert.equal(g.reads.follows || 0, 0);
    await p.getByRole("button", { name: "Mídia", exact: true }).click();
    await p
      .getByRole("alert")
      .filter({ hasText: "Não foi possível carregar esta seção do perfil" })
      .waitFor();
    assert.equal(
      await p
        .getByRole("heading", { name: "Atleta Teste", exact: true })
        .isVisible(),
      true,
    );
    await p.getByRole("button", { name: "Tentar novamente" }).click();
    await p.locator("main .gallery").waitFor();
    await p.getByRole("button", { name: /^Seguidores/ }).click();
    await p.getByText("Nenhum atleta nesta lista.").waitFor();
    assert.equal(g.reads.follows, 1);
    const u = await mockPage(browser, true);
    await u.page.goto(root + "/");
    await u.page.getByText("Lance de teste", { exact: true }).waitFor();
    const before = u.reads.player_directory;
    await u.page.getByRole("button", { name: "Curtir" }).click();
    await u.page
      .locator('button[aria-label="Curtir"][aria-pressed="true"]')
      .waitFor();
    assert.equal(
      u.reads.player_directory,
      before,
      "Curtir não deve recarregar diretório inteiro",
    );
    await u.page.getByRole("button", { name: "Curtir" }).click();
    await u.page
      .locator('button[aria-label="Curtir"][aria-pressed="false"]')
      .waitFor();
    assert.equal(u.reads.player_directory, before);
    await u.page.setViewportSize({ width: 360, height: 800 });
    await u.page.getByRole("button", { name: "Reagir com emoji" }).click();
    const picker = await u.page
      .getByRole("group", { name: "Escolha sua reação" })
      .boundingBox();
    assert(
      picker.x >= 0 && picker.x + picker.width <= 360,
      "emoji menu should remain inside mobile viewport",
    );
    await u.page.getByRole("button", { name: "Fogo (0)", exact: true }).click();
    await u.page
      .locator('button[aria-label="Reagir com emoji"][aria-pressed="true"]')
      .waitFor();
    await u.page.getByRole("button", { name: "Reagir com emoji" }).click();
    await u.page
      .getByRole("button", { name: "Fogo (1)", exact: true })
      .waitFor();
    await u.page
      .getByRole("button", { name: "Aplausos (0)", exact: true })
      .click();
    await u.page.getByRole("button", { name: "Reagir com emoji" }).click();
    await u.page
      .getByRole("button", { name: "Aplausos (1)", exact: true })
      .waitFor();
    await u.page
      .getByRole("button", { name: "Fogo (0)", exact: true })
      .waitFor();
    await u.page
      .getByRole("button", { name: "Aplausos (1)", exact: true })
      .click();
    await u.page
      .locator('button[aria-label="Reagir com emoji"][aria-pressed="false"]')
      .waitFor();
    assert.equal(u.reads.player_directory, before);
    await u.page.setViewportSize({ width: 1280, height: 800 });
    await u.page.getByRole("button", { name: "Salvar", exact: true }).click();
    await u.page
      .getByRole("navigation")
      .getByRole("link", { name: "Salvos" })
      .click();
    await u.page.getByText("Lance de teste", { exact: true }).waitFor();
    await u.page
      .locator('button[aria-label="Salvar"][aria-pressed="true"]')
      .click();
    await u.page.getByText("Sem publicações salvas").waitFor();
    // The only browser errors we allow are the intentionally blocked PWA registration.
    assert.equal(
      [...g.errors, ...u.errors].filter((e) => !e.includes("Service Worker"))
        .length,
      0,
    );
    console.log(
      "OK: retry on feed/media outage, header retained, lazy chart/validation, tabs fetched on demand, like/unlike without global directory reload and saved feed refreshed after delayed global response",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
