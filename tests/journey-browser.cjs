const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const ids = {
  captain: "11111111-1111-4111-8111-111111111111",
  athlete: "22222222-2222-4222-8222-222222222222",
  team: "33333333-3333-4333-8333-333333333333",
  member: "44444444-4444-4444-8444-444444444444",
};
const base = {
  age: 24,
  height: 178,
  dominant: "Direito",
  sport: "Futebol",
  pos: "Meia",
  secondary: [],
  availability: "Disponível",
  uf: "SP",
  games: 3,
  wins: 1,
  goals: 1,
  assists: 1,
  cards: 0,
  fair: 10,
  following: 0,
  followers: 0,
  worth: 1000,
};
const profiles = [
  {
    ...base,
    id: ids.captain,
    username: "capitao",
    name: "Capitão Teste",
    city: "Tatuí",
    fee_cents: 0,
  },
  {
    ...base,
    id: ids.athlete,
    username: "atleta",
    name: "Atleta Teste",
    city: "Boituva",
    fee_cents: 8000,
  },
];
const teams = [
  {
    id: ids.team,
    owner_id: ids.captain,
    name: "União Teste",
    slug: "uniao-teste",
    sport: "Futebol",
    city: "Tatuí",
    uf: "SP",
  },
];
const members = [
  {
    id: ids.member,
    team: ids.team,
    player: ids.captain,
    role: "Capitão",
    joined: "2026-01-01",
    left_at: null,
  },
];
const invitations = [];
const calls = [];
const posts = [],
  messages = [],
  rooms = [],
  uploads = [];
const smallPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM0cAAAAASUVORK5CYII=",
  "base64",
);
const postId = "66666666-6666-4666-8666-666666666666";
const roomId = "77777777-7777-4777-8777-777777777777";
function fakeSession(id) {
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
async function contextFor(browser, id) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error("PAGE ERROR:", e.message);
  });
  await page.addInitScript(
    ({ session }) =>
      localStorage.setItem(
        "sb-zierjtacgmampicregxt-auth-token",
        JSON.stringify(session),
      ),
    { session: fakeSession(id) },
  );
  await page.routeWebSocket("wss://zierjtacgmampicregxt.supabase.co/**", (ws) =>
    ws.close(),
  );
  await page.route(
    "https://zierjtacgmampicregxt.supabase.co/**",
    async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        table = url.pathname.split("/").pop();
      const reply = (data) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
          },
          body: JSON.stringify(data),
        });
      if (req.method() === "OPTIONS") return reply({});
      if (url.pathname.includes("/auth/v1/user"))
        return reply(fakeSession(id).user);
      if (url.pathname.includes("/storage/v1/object/public/"))
        return route.fulfill({
          status: 200,
          contentType: "image/png",
          body: smallPng,
        });
      if (
        url.pathname.includes("/storage/v1/object/") &&
        req.method() === "POST"
      ) {
        uploads.push(url.pathname);
        return reply({ Key: url.pathname.split("/storage/v1/object/")[1] });
      }
      if (table === "my_plan") return reply("FREE");
      if (table === "posts") {
        const postFilter = url.searchParams.get("id");
        const publisherFilter = url.searchParams.get("publisher");
        if (req.method() === "POST") {
          posts.push({
            ...req.postDataJSON(),
            id: postId,
            created: new Date().toISOString(),
            post_likes: [],
            post_comments: [],
          });
          return reply(null);
        }
        if (req.method() === "PATCH") {
          const target = posts.find((x) => "eq." + x.id === postFilter);
          assert(target);
          Object.assign(target, req.postDataJSON(), {
            edited_at: new Date().toISOString(),
          });
          return reply({ id: target.id });
        }
        return reply(
          posts.filter(
            (x) =>
              (!postFilter || postFilter === "eq." + x.id) &&
              (!publisherFilter ||
                (publisherFilter === "is.null"
                  ? !x.publisher
                  : publisherFilter === "eq." + x.publisher)),
          ),
        );
      }
      if (table === "messages" && req.method() === "POST") {
        messages.push(req.postDataJSON());
        return reply(null);
      }
      if (table === "action") {
        const args = req.postDataJSON();
        calls.push(args);
        if (args.op === "dm") {
          if (!rooms.length)
            rooms.push({ id: roomId, a: id, b: args.d.player });
          return reply(roomId);
        }
        if (args.op === "invite")
          invitations.push({
            team: args.d.team,
            player: args.d.player,
            fee_cents: args.d.fee,
            offered_until: args.d.until,
            terms: args.d.terms,
          });
        if (args.op === "join") {
          const i = invitations.findIndex(
            (x) => x.player === id && x.team === args.d.team,
          );
          assert(i >= 0);
          invitations.splice(i, 1);
          members.push({
            id: "55555555-5555-4555-8555-555555555555",
            team: args.d.team,
            player: id,
            role: "Atleta",
            joined: "2026-12-25",
            left_at: null,
          });
        }
        return reply(null);
      }
      return reply(
        {
          player_directory: profiles,
          teams,
          team_members: members,
          invitations,
          conversations: rooms,
          messages,
        }[table] || [],
      );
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
    const cap = await contextFor(browser, ids.captain);
    const p = cap.page;
    await p.goto(root + "/jogadores");
    await p.getByRole("heading", { name: "Jogadores", exact: true }).waitFor();
    await p.getByRole("button", { name: "Abrir menu" }).click();
    await p
      .getByRole("navigation", { name: "Atalhos da conta" })
      .getByRole("link", { name: "Propostas" })
      .waitFor();
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await p.getByLabel("Alternar perfil no celular").selectOption(ids.team);
    await p
      .getByRole("heading", { name: "União Teste", exact: true })
      .waitFor();
    await p.locator("footer").getByRole("link", { name: "Publicar" }).click();
    await p.getByRole("heading", { name: "Nova publicação" }).waitFor();
    assert.equal(
      await p.locator("main form select").first().inputValue(),
      ids.team,
    );
    assert.equal(
      await p
        .locator('main select[name="sport"],main select[name="pos"]')
        .count(),
      0,
    );
    await p.locator('main input[type="file"][multiple]').setInputFiles([
      { name: "primeira.png", mimeType: "image/png", buffer: smallPng },
      { name: "segunda.png", mimeType: "image/png", buffer: smallPng },
    ]);
    await p.getByRole("button", { name: "Mover mídia 2 para trás" }).click();
    assert.match(
      await p.locator(".mediaOrder").first().innerText(),
      /1\. segunda\.png/,
    );
    await p.locator("main form select").nth(1).selectOption("square");
    await p.locator("main form select").nth(2).selectOption("Vibrante");
    await p
      .getByPlaceholder("Ex.: Golaço no último minuto")
      .fill("Treino de hoje");
    await p
      .getByLabel("Legenda da publicação")
      .fill("Publicação fictícia do time");
    await p
      .locator("main")
      .getByRole("button", { name: "Publicar", exact: true })
      .click();
    await p.getByText("Publicação fictícia do time", { exact: true }).waitFor();
    assert.equal(posts.length, 1);
    assert.equal(posts[0].publisher, ids.team);
    assert.equal(posts[0].slides.length, 1);
    assert.equal(posts[0].design.filter, "Vibrante");
    assert.equal(uploads.length, 2);
    await p
      .locator("main")
      .getByRole("link", { name: "Editar", exact: true })
      .click();
    await p.getByRole("heading", { name: "Editar publicação" }).waitFor();
    assert.equal(
      await p.getByLabel("Legenda da publicação").inputValue(),
      "Publicação fictícia do time",
    );
    await p.getByLabel("Legenda da publicação").fill("Legenda corrigida");
    await p.getByRole("button", { name: "Salvar alterações" }).click();
    await p.getByText("Legenda corrigida", { exact: true }).waitFor();
    assert.equal(posts[0].caption, "Legenda corrigida");
    assert.equal(uploads.length, 2);
    await p.getByText("Enviar a alguém", { exact: true }).click();
    await p
      .locator("main details")
      .filter({ hasText: "Enviar a alguém" })
      .getByRole("button", { name: "Enviar", exact: true })
      .click();
    await p
      .getByText("Publicação enviada para Atleta Teste", { exact: false })
      .waitFor();
    assert.equal(messages[0].body, "/post/" + postId);
    await p.getByRole("link", { name: "Perfil ativo" }).click();
    await p
      .getByRole("heading", { name: "União Teste", exact: true })
      .waitFor();
    await p.getByRole("link", { name: "Buscar jogadores" }).click();
    await p.getByRole("heading", { name: "Jogadores", exact: true }).waitFor();
    assert.equal(await p.locator(".directoryPlayer").count(), 1);
    await p.getByRole("link", { name: "Ver ficha" }).click();
    await p
      .getByRole("heading", { name: "Atleta Teste", exact: true })
      .waitFor();
    await p.getByRole("heading", { name: "Propor contratação" }).waitFor();
    await p.locator('input[name="until"]').fill("2027-12-31");
    await p
      .locator('textarea[name="terms"]')
      .fill("Teste local, 80 reais por partida.");
    await p.getByRole("button", { name: "Enviar proposta" }).click();
    await p.getByText("Proposta enviada", { exact: false }).waitFor();
    assert.equal(calls.filter((x) => x.op === "invite").length, 1);
    assert.equal(invitations[0].fee_cents, 8000);
    await p.getByRole("button", { name: "Abrir menu" }).click();
    await p
      .getByRole("navigation", { name: "Atalhos da conta" })
      .getByRole("link", { name: "Propostas" })
      .click();
    await p.getByRole("button", { name: "Retirar proposta" }).waitFor();
    assert.match(await p.locator("main").innerText(), /80,00/);
    const athlete = await contextFor(browser, ids.athlete);
    const a = athlete.page;
    await a.goto(root + "/jogadores");
    await a.getByRole("heading", { name: "Jogadores", exact: true }).waitFor();
    await a.getByRole("button", { name: "Abrir menu" }).click();
    await a
      .getByRole("navigation", { name: "Atalhos da conta" })
      .getByRole("link", { name: /Propostas/ })
      .click();
    await a.getByRole("button", { name: "Aceitar proposta" }).click();
    await a.getByText("Nenhuma proposta no momento").waitFor();
    assert.equal(calls.filter((x) => x.op === "join").length, 1);
    assert(
      members.some((x) => x.player === ids.athlete && x.team === ids.team),
    );
    assert.equal(cap.errors.length + athlete.errors.length, 0);
    console.log(
      "OK: captain mobile menu, team switch, carousel/reorder, post/edit/share, recruitment directory, proposal at R$80, athlete accepts, membership updated in mock",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
