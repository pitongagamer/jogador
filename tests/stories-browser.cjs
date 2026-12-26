const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const ids = {
  owner: "11111111-1111-4111-8111-111111111111",
  follower: "22222222-2222-4222-8222-222222222222",
  stranger: "33333333-3333-4333-8333-333333333333",
};
const profiles = Object.entries(ids).map(([username, id]) => ({
  id,
  username,
  name:
    username === "owner"
      ? "Dona do story"
      : username === "follower"
        ? "Seguidor de teste"
        : "Outro jogador",
  city: "Tatuí",
  uf: "SP",
  age: 23,
  height: 175,
  pos: "Meia",
  sport: "Futebol",
  secondary: [],
  dominant: "Direito",
  availability: "Disponível",
  games: 0,
  wins: 0,
  goals: 0,
  assists: 0,
  followers: 0,
  following: 0,
  fee_cents: 0,
  worth: 1000,
}));
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM0cAAAAASUVORK5CYII=",
  "base64",
);
const now = Date.now();
const stories = [
  {
    id: "expired",
    actor: ids.owner,
    media: ids.owner + "/expired.png",
    publisher: null,
    video: false,
    caption: "Expirado",
    audience: "public",
    created: new Date(now - 90000000).toISOString(),
    expires_at: new Date(now - 3600000).toISOString(),
  },
];
const views = [],
  uploads = [],
  signRequests = [];
function session(id) {
  const user = {
    id,
    aud: "authenticated",
    role: "authenticated",
    email: "fixture@example.invalid",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const expires_at = Math.floor(Date.now() / 1000) + 7200;
  return {
    access_token:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
      Buffer.from(
        JSON.stringify({
          sub: id,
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
}
function visible(row, id) {
  return (
    Date.parse(row.expires_at) > Date.now() &&
    (row.actor === id || row.audience === "public" || id === ids.follower)
  );
}
async function pageFor(browser, id) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (s) =>
      localStorage.setItem(
        "sb-zierjtacgmampicregxt-auth-token",
        JSON.stringify(s),
      ),
    session(id),
  );
  await page.routeWebSocket("wss://zierjtacgmampicregxt.supabase.co/**", (ws) =>
    ws.close(),
  );
  await page.route(
    "https://zierjtacgmampicregxt.supabase.co/**",
    async (route) => {
      const req = route.request(),
        u = new URL(req.url()),
        t = u.pathname.split("/").pop(),
        m = req.method();
      const reply = (v, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
          },
          body: JSON.stringify(v),
        });
      if (m === "OPTIONS") return reply({});
      if (u.pathname.includes("/auth/v1/user")) return reply(session(id).user);
      if (u.pathname.includes("/storage/v1/object/sign/stories/")) {
        const path = decodeURIComponent(
          u.pathname.split("/storage/v1/object/sign/stories/")[1],
        );
        if (m === "POST") {
          const row = stories.find((s) => s.media === path && visible(s, id));
          assert(row, "no unauthorized signing");
          const ttl = req.postDataJSON().expiresIn;
          assert(ttl <= 90 && ttl > 0);
          signRequests.push({ id, path, ttl });
          return reply({
            signedURL: "/object/sign/stories/" + path + "?token=fixture",
          });
        }
        return route.fulfill({
          status: 200,
          contentType: "image/png",
          body: png,
        });
      }
      if (u.pathname.includes("/storage/v1/object/stories/") && m === "POST") {
        uploads.push(u.pathname);
        return reply({ Key: u.pathname.split("/storage/v1/object/")[1] });
      }
      if (u.pathname.endsWith("/storage/v1/object/stories") && m === "DELETE")
        return reply([]);
      if (t === "stories") {
        if (m === "POST") {
          const d = req.postDataJSON();
          stories.push({
            ...d,
            id: "story-" + (stories.length + 1),
            created: new Date().toISOString(),
            expires_at: new Date(Date.now() + 86400000).toISOString(),
          });
          return reply(null);
        }
        if (m === "DELETE") {
          const sid = u.searchParams.get("id").slice(3);
          const index = stories.findIndex(
            (x) => x.id === sid && x.actor === id,
          );
          assert(index >= 0);
          stories.splice(index, 1);
          return reply({ id: sid });
        }
        const data = stories.filter((x) => visible(x, id));
        return reply(data);
      }
      if (t === "story_views") {
        if (m === "POST") {
          const d = req.postDataJSON();
          assert.equal(d.viewer, id);
          assert(
            stories.some(
              (s) => s.id === d.story_id && visible(s, id) && s.actor !== id,
            ),
          );
          if (!views.some((v) => v.story_id === d.story_id && v.viewer === id))
            views.push({ ...d, seen_at: new Date().toISOString() });
          return reply(null);
        }
        const story = u.searchParams.get("story_id")?.slice(3),
          viewer = u.searchParams.get("viewer")?.slice(3);
        return reply(
          views.filter(
            (v) =>
              (!viewer || v.viewer === viewer) &&
              (!story || v.story_id === story) &&
              (v.viewer === id ||
                stories.some((s) => s.id === v.story_id && s.actor === id)),
          ),
        );
      }
      if (t === "my_plan") return reply("FREE");
      if (t === "player_directory") return reply(profiles);
      return reply([]);
    },
  );
  return { page, errors };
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
    const own = await pageFor(browser, ids.owner),
      p = own.page;
    await p.goto(root);
    await p.getByRole("button", { name: "Criar story" }).click();
    await p.getByRole("heading", { name: "Novo story" }).waitFor();
    await p
      .getByLabel("Foto ou vídeo do story")
      .setInputFiles({
        name: "fixture.png",
        mimeType: "image/png",
        buffer: png,
      });
    // Parent may supply a custom mention-capable caption editor.
    await p.locator(".storyComposer textarea").fill("Treino com @follower");
    await p.getByLabel("Quem pode ver").selectOption("followers");
    await p.getByRole("button", { name: "Publicar story" }).click();
    await p
      .getByRole("button", { name: "Ver stories de Dona do story" })
      .waitFor();
    assert.equal(uploads.length, 1);
    assert.equal(stories[1].audience, "followers");
    assert.equal(stories[1].caption, "Treino com @follower");
    assert.equal(stories[1].actor, ids.owner);
    await p
      .getByRole("button", { name: "Ver stories de Dona do story" })
      .click();
    const d = p.getByRole("dialog", { name: "Visualizador de stories" });
    await d.getByRole("button", { name: "Pausar story" }).click();
    await d.getByRole("button", { name: "Visualizações" }).click();
    await d.getByText("0 visualizações").waitFor();
    await d.getByRole("button", { name: "Fechar stories" }).click();
    assert.equal(views.length, 0);
    const other = await pageFor(browser, ids.stranger);
    await other.page.goto(root);
    await other.page.getByRole("button", { name: "Criar story" }).waitFor();
    assert.equal(
      await other.page
        .getByRole("button", { name: "Ver stories de Dona do story" })
        .count(),
      0,
    );
    const follower = await pageFor(browser, ids.follower),
      f = follower.page;
    await f.goto(root);
    await f
      .getByRole("button", { name: "Ver stories de Dona do story" })
      .click();
    const fd = f.getByRole("dialog", { name: "Visualizador de stories" });
    await fd.getByRole("button", { name: "Pausar story" }).click();
    await f.waitForFunction(
      () =>
        document.querySelector(".storyMedia img")?.complete &&
        document.querySelector(".storyMedia img")?.naturalWidth > 0,
    );
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(views.length, 1);
    assert.equal(views[0].viewer, ids.follower);
    assert.equal(
      await fd.getByRole("button", { name: "Excluir", exact: true }).count(),
      0,
    );
    await fd.getByRole("button", { name: "Fechar stories" }).click();
    await f
      .getByRole("button", { name: "Ver stories de Dona do story" })
      .click();
    await fd.getByRole("button", { name: "Pausar story" }).click();
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(views.length, 1);
    await fd.getByRole("button", { name: "Fechar stories" }).click();
    await p
      .getByRole("button", { name: "Ver stories de Dona do story" })
      .click();
    await d.getByRole("button", { name: "Visualizações" }).click();
    await d.getByText("Seguidor de teste").waitFor();
    await d.getByText("1 visualizações").waitFor();
    await d.getByRole("button", { name: "Fechar visualizações" }).click();
    await d.getByRole("button", { name: "Excluir", exact: true }).click();
    await d.getByRole("button", { name: "Confirmar exclusão" }).click();
    await d.waitFor({ state: "detached" });
    assert.equal(stories.length, 1);
    assert.equal(stories[0].id, "expired");
    assert(signRequests.length >= 3);
    assert.deepEqual([...own.errors, ...follower.errors, ...other.errors], []);
    console.log(
      "OK: mobile story compose privately, authorized viewer, no own view, dedup, follower audience, signed TTL, owner viewers, delete",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
