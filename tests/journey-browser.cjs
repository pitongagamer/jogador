const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const ids = {
  captain: "11111111-1111-4111-8111-111111111111",
  athlete: "22222222-2222-4222-8222-222222222222",
  team: "33333333-3333-4333-8333-333333333333",
  member: "44444444-4444-4444-8444-444444444444",
  outsider: "88888888-8888-4888-8888-888888888888",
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
    market_unlocked: true,
  },
  {
    ...base,
    id: ids.athlete,
    username: "atleta",
    name: "Atleta Teste",
    city: "Boituva",
    fee_cents: 8000,
    worth: null,
    market_unlocked: false,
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
const deals = [];
const dealReads = [];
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
const biaPosts = [];
const storyPosts = [],
  storyViews = [];
let biaCfg = {
  enabled: false,
  interval_hours: 24,
  interval_minutes: 1440,
  post_count: 1,
  published_count: 0,
  random_text: false,
  random_remaining: 800,
  preview_caption: "Exemplo de dica inédita",
  captions: ["Teste inicial"],
  media_kind: "photo",
  next_run: null,
  last_run: null,
};
async function contextFor(browser, id, plan = "FREE") {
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
  if (id)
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
        url.pathname.includes("/storage/v1/object/sign/") &&
        req.method() === "POST"
      )
        return reply({
          signedURL: "/object/sign/stories/mock.png?token=fixture",
        });
      if (
        url.pathname.includes("/storage/v1/object/sign/") &&
        req.method() === "GET"
      )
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
      if (table === "my_plan") return reply(plan);
      if (table === "stories") {
        if (req.method() === "POST") {
          storyPosts.push({
            ...req.postDataJSON(),
            id: "55555555-5555-4555-8555-555555555555",
            created: new Date().toISOString(),
            expires_at: new Date(Date.now() + 86400000).toISOString(),
          });
          return reply(null);
        }
        if (req.method() === "DELETE") {
          const index = storyPosts.findIndex(
            (s) => "eq." + s.id === url.searchParams.get("id"),
          );
          if (index >= 0) storyPosts.splice(index, 1);
          return reply(null);
        }
        return reply(storyPosts);
      }
      if (table === "story_views") {
        if (req.method() === "POST") {
          storyViews.push(req.postDataJSON());
          return reply(null);
        }
        return reply(
          storyViews.filter(
            (v) =>
              !url.searchParams.get("viewer") ||
              "eq." + v.viewer === url.searchParams.get("viewer"),
          ),
        );
      }
      if (table === "bia_test_posts") return reply(biaPosts);
      if (table === "bia_delete_post" && plan === "ADM") {
        const index = biaPosts.findIndex(
          (x) => x.id === req.postDataJSON().p_post_id,
        );
        if (index >= 0) biaPosts.splice(index, 1);
        return reply(index >= 0);
      }
      if (table === "bia_campaign_admin" && plan === "ADM") {
        const args = req.postDataJSON();
        if (args.p_action === "save")
          biaCfg = {
            ...biaCfg,
            enabled: args.p_enabled,
            interval_minutes: args.p_interval_minutes,
            post_count: args.p_post_count,
            published_count: 0,
            random_text: args.p_random_text,
            captions: args.p_captions || biaCfg.captions,
            media_kind: args.p_media_kind,
            next_run: args.p_enabled
              ? new Date(Date.now() + 3600000).toISOString()
              : null,
          };
        if (args.p_action === "publish") {
          biaCfg.manual_success = true;
          const caption = biaCfg.random_text
            ? "Dica inédita " + biaCfg.random_remaining--
            : biaCfg.captions[0];
          biaPosts.push({
            id: "test-bia-" + biaPosts.length,
            caption,
            media_kind: biaCfg.media_kind,
            manual_test: true,
            created: new Date().toISOString(),
          });
        }
        if (args.p_action === "pause") {
          biaCfg.enabled = false;
          biaCfg.next_run = null;
        }
        if (args.p_action === "resume") {
          biaCfg.enabled = true;
          biaCfg.next_run = new Date(Date.now() + 3600000).toISOString();
        }
        if (args.p_action === "clear") {
          biaPosts.length = 0;
          biaCfg.enabled = false;
          biaCfg.next_run = null;
        }
        return reply(biaCfg);
      }
      if (table === "agreed_fees") {
        dealReads.push(id);
        const filter = url.searchParams.get("membership");
        return reply(
          deals.filter((x) => {
            const member = members.find((m) => m.id === x.membership);
            return (
              "eq." + x.membership === filter &&
              id &&
              (member.player === id ||
                teams.some((t) => t.owner_id === id && t.id === member.team))
            );
          }),
        );
      }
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
          const [accepted] = invitations.splice(i, 1);
          const membership = "55555555-5555-4555-8555-555555555555";
          deals.push({
            membership,
            fee_cents: accepted.fee_cents,
            terms: accepted.terms,
            agreed_at: "2026-12-25T12:00:00Z",
          });
          members.push({
            id: membership,
            team: args.d.team,
            player: id,
            role: "Atleta",
            joined: "2026-12-25",
            contract_until: accepted.offered_until,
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
          invitations: invitations.filter(
            (x) =>
              id &&
              (x.player === id ||
                teams.some((t) => t.id === x.team && t.owner_id === id)),
          ),
          conversations: rooms,
          messages,
        }[table] || [],
      );
    },
  );
  return { page, errors };
}
async function testClips(browser, root) {
  const cap = await contextFor(browser, ids.captain);
  const p = cap.page;
  try {
    const webm = await p.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 180;
      canvas.height = 320;
      const ctx = canvas.getContext("2d");
      const recorder = new MediaRecorder(canvas.captureStream(12), {
        mimeType: "video/webm",
      });
      const blob = new Promise(
        (resolve) => (recorder.ondataavailable = (e) => resolve(e.data)),
      );
      recorder.start();
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? "green" : "black";
        ctx.fillRect(0, 0, 180, 320);
        await new Promise((r) => setTimeout(r, 80));
      }
      recorder.stop();
      return Array.from(new Uint8Array(await (await blob).arrayBuffer()));
    });
    const clips = [1, 2].map((n) => ({
      actor: ids.athlete,
      created: new Date().toISOString(),
      id: postId.slice(0, -1) + n,
      media: n + ".webm",
      caption: "Lance " + n,
      video: true,
      post_likes: [],
      post_comments: [],
    }));
    let likes = 0;
    await p.route("**/rest/v1/posts?*", (r) =>
      r.fulfill({
        json: r.request().url().includes("video=eq.true") ? clips : [],
      }),
    );
    await p.route("**/rest/v1/post_likes*", (r) => {
      likes++;
      return r.fulfill({ json: null });
    });
    await p.route("**/*.webm", (r) =>
      r.fulfill({ contentType: "video/webm", body: Buffer.from(webm) }),
    );
    await p.goto(root);
    p.setDefaultTimeout(10000);
    await p.getByRole("button", { name: "Vídeos", exact: true }).click();
    const d = p.locator("dialog");
    await d.getByText("Lance 1").waitFor();
    await p.waitForFunction(
      () => document.querySelector("dialog video")?.currentTime > 0,
    );
    await d.getByLabel("Ativar som").click();
    const client = await p.context().newCDPSession(p);
    async function touch(type, x, y) {
      await client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
    }
    await touch("touchStart", 160, 500);
    await touch("touchMove", 160, 200);
    await touch("touchEnd");
    await d.getByText("Lance 2").waitFor();
    assert.equal(await d.locator("video").evaluate((v) => v.muted), false);
    await p.touchscreen.tap(140, 330);
    await p.touchscreen.tap(140, 330);
    await p.waitForTimeout(500);
    await d.getByRole("button", { name: "Reagir com emoji" }).click();
    const picker = await d
      .getByRole("group", { name: "Escolha sua reação" })
      .boundingBox();
    assert(
      picker.x >= 0 && picker.x + picker.width <= 360,
      "clip emoji menu inside viewport",
    );
    await d.getByRole("button", { name: "Reagir com emoji" }).click();
    await d.getByLabel("Comentários", { exact: true }).click();
    await d.getByPlaceholder("Comente o lance").waitFor();
    await d.getByLabel("Fechar comentários").click();
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.keyboard.press("ArrowUp");
    await d.getByText("Lance 1").waitFor();
    await p.keyboard.press("Escape");
    await d.waitFor({ state: "detached" });
    assert.equal(likes, 1);
    assert.deepEqual(cap.errors, []);
  } finally {
    await p.close();
  }
}
async function testStoryIntegration(browser, root) {
  const cap = await contextFor(browser, ids.captain);
  const p = cap.page;
  const viewer = await contextFor(browser, ids.athlete);
  try {
    await p.goto(root);
    await p.getByRole("button", { name: "Criar story" }).click();
    await p.getByRole("heading", { name: "Novo story" }).waitFor();
    await p.getByRole("button", { name: "Feed", exact: true }).click();
    await p.getByRole("heading", { name: "Nova publicação" }).waitFor();
    await p.getByRole("button", { name: "Story", exact: true }).click();
    await p.getByRole("heading", { name: "Novo story" }).waitFor();
    await p.getByLabel("Foto ou vídeo do story").setInputFiles({
      name: "story.png",
      mimeType: "image/png",
      buffer: smallPng,
    });
    await p.getByLabel("Legenda do Story").fill("Treino com @at");
    await p
      .getByRole("group", { name: "Sugestões de menção" })
      .getByRole("button", { name: /Atleta Teste/ })
      .click();
    await p
      .getByRole("button", { name: "Publicar story", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Ver stories de Capitão Teste" })
      .waitFor();
    assert.equal(storyPosts.length, 1);
    assert.equal(storyPosts[0].caption, "Treino com @atleta");
    assert.equal(storyPosts[0].audience, "public");
    assert.equal(posts.length, 0);
    await viewer.page.goto(root);
    await viewer.page
      .getByRole("button", { name: "Ver stories de Capitão Teste" })
      .click();
    await viewer.page
      .getByRole("link", { name: "@atleta", exact: true })
      .waitFor();
    assert.equal(
      await viewer.page
        .getByRole("link", { name: "@atleta", exact: true })
        .getAttribute("href"),
      "/atleta/atleta",
    );
    await viewer.page.close();
    await p.close();
  } finally {
    await cap.page.close().catch(() => {});
    await viewer.page.close().catch(() => {});
    storyPosts.length = 0;
    storyViews.length = 0;
    uploads.length = 0;
  }
}
async function testBia(browser, root) {
  const adm = await contextFor(browser, ids.captain, "ADM");
  const p = adm.page;
  const normal = await contextFor(browser, ids.captain, "PRO");
  try {
    await p.goto(root + "/painel");
    await p.getByRole("button", { name: "Bia IA", exact: true }).click();
    await p
      .getByRole("heading", { name: "Bia IA · Conteúdo de teste" })
      .waitFor();
    await p.getByLabel("Ativar postagem automática").check();
    await p.getByLabel("Intervalo", { exact: true }).fill("4");
    await p.getByLabel("Quantidade de publicações").fill("2");
    assert.equal(
      await p.getByRole("button", { name: "Salvar configuração" }).isDisabled(),
      true,
    );
    await p.getByLabel("Quantidade de publicações").fill("1");
    await p
      .getByLabel("Legendas (uma por linha, máximo 12)")
      .fill("Teste da Bia no navegador");
    await p.getByRole("button", { name: "Salvar configuração" }).click();
    await p.getByText("Configuração salva.").waitFor();
    assert.equal(biaCfg.interval_minutes, 240);
    assert.equal(biaCfg.post_count, 1);
    await p.getByRole("button", { name: "Publicar teste agora" }).click();
    await p.getByText("Publicação de teste criada!").waitFor();
    const now = Date.now();
    biaPosts[0].created = new Date(now - 1000).toISOString();
    const fixturePosts = [
      {
        id: "feed-newer",
        actor: ids.athlete,
        caption: "Atleta mais recente",
        created: new Date(now).toISOString(),
        media: "newer.png",
        post_likes: [],
        post_comments: [],
      },
      {
        id: "feed-older",
        actor: ids.athlete,
        caption: "Atleta mais antigo",
        created: new Date(now - 2000).toISOString(),
        media: "older.png",
        post_likes: [],
        post_comments: [],
      },
    ];
    posts.push(...fixturePosts);
    await normal.page.goto(root);
    await normal.page
      .getByText("Teste da Bia no navegador", { exact: true })
      .waitFor();
    await normal.page
      .getByText("Personagem IA · Publicação de teste")
      .waitFor();
    const card = normal.page
      .locator("article.guide")
      .filter({ hasText: "Teste da Bia no navegador" });
    assert.equal(
      await card.getByRole("button", { name: "Excluir publicação" }).count(),
      0,
    );
    const photo = card.locator("img.biaPostPhoto");
    await photo.scrollIntoViewIfNeeded();
    await normal.page.waitForFunction(() => {
      const image = document.querySelector("img.biaPostPhoto");
      return image?.complete && image.naturalWidth > 100;
    });
    for (const width of [360, 1280]) {
      await normal.page.setViewportSize({ width, height: 800 });
      const dimensions = await photo.evaluate((img) => {
        const style = getComputedStyle(img);
        const card = img.closest("article");
        const avatar = card.querySelector(".row img");
        return {
          media: img.getBoundingClientRect().width,
          card: card.clientWidth,
          mediaHeight: img.getBoundingClientRect().height,
          avatar: avatar.getBoundingClientRect().width,
          avatarHeight: avatar.getBoundingClientRect().height,
          radius: style.borderRadius,
          fit: style.objectFit,
        };
      });
      assert(dimensions.media >= dimensions.card - 2, "Photo fills card");
      assert(dimensions.mediaHeight > 200, "Photo is not a tiny avatar");
      assert.equal(dimensions.radius, "0px");
      assert.equal(dimensions.fit, "contain");
      assert.equal(dimensions.avatar, 44);
      assert.equal(dimensions.avatarHeight, 44);
    }
    await normal.page.setViewportSize({ width: 360, height: 800 });
    assert.equal(
      await normal.page.getByRole("button", { name: "Ouvir a Bia" }).count(),
      0,
    );
    const ordered = await normal.page
      .locator("[data-feed-created]")
      .evaluateAll((nodes) =>
        nodes.map((node) => ({
          kind: node.dataset.feedKind,
          time: Date.parse(node.dataset.feedCreated),
        })),
      );
    assert.deepEqual(
      ordered.map((p) => p.kind),
      ["post", "bia", "post"],
    );
    assert(
      ordered.every((p, i) => i === 0 || ordered[i - 1].time >= p.time),
      "chronological order",
    );
    biaPosts[0].created = new Date(now + 2000).toISOString();
    await normal.page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await normal.page.waitForFunction(
      () =>
        document
          .querySelector("[data-feed-created]")
          ?.getAttribute("data-feed-kind") === "bia",
    );
    assert.equal(
      await normal.page
        .locator("[data-feed-created]")
        .first()
        .getAttribute("data-feed-kind"),
      "bia",
    );
    await normal.page
      .getByRole("button", { name: "Seguindo", exact: true })
      .click();
    assert.equal(
      await normal.page
        .getByText("Teste da Bia no navegador", { exact: true })
        .count(),
      0,
    );
    posts.splice(0, posts.length);
    await normal.page.goto(root + "/painel");
    await normal.page
      .getByRole("button", { name: "Elenco", exact: true })
      .waitFor();
    assert.equal(
      await normal.page
        .getByRole("button", { name: "Bia IA", exact: true })
        .count(),
      0,
    );
    await p.getByRole("button", { name: "Pausar campanha" }).click();
    await p.getByText("Campanha pausada.").waitFor();
    await p.getByLabel("Texto aleatório, sem repetir").check();
    await p.getByLabel("Mídia", { exact: true }).selectOption("video");
    await p.getByText("Exemplo de texto aleatório", { exact: true }).click();
    const intro = p.getByLabel("Apresentação narrada da Bia (prévia)");
    assert.equal(
      await intro.getAttribute("src"),
      "/campo/bia-intro.mp4?v=20261226",
    );
    assert.equal(
      await intro.getAttribute("poster"),
      "/campo/bia.webp?v=20261226",
    );
    assert.equal(
      await intro.evaluate(
        (video) => video.controls && !video.autoplay && !video.muted,
      ),
      true,
    );
    const introResponse = await p.request.get(root + "/campo/bia-intro.mp4");
    assert.equal(introResponse.status(), 200);
    assert.match(introResponse.headers()["content-type"], /video\/mp4/);
    await p.getByLabel("Quantidade de publicações").fill("4");
    await p.getByLabel("Unidade do intervalo").selectOption("minutes");
    await p.getByLabel("Intervalo", { exact: true }).fill("5");
    await p.getByRole("button", { name: "Salvar configuração" }).click();
    await p.getByText("Configuração salva.").waitFor();
    assert.equal(biaCfg.post_count, 4);
    assert.equal(biaCfg.interval_minutes, 5);
    assert.equal(biaCfg.random_text, true);
    assert.equal(biaCfg.media_kind, "video");
    assert.equal(biaCfg.enabled, false);
    await p.getByRole("button", { name: "Publicar teste agora" }).click();
    await p.getByText("Publicação de teste criada!").waitFor();
    await p.getByRole("button", { name: "Publicar teste agora" }).click();
    await p.getByText("Publicação de teste criada!").waitFor();
    assert.notEqual(biaPosts.at(-1).caption, biaPosts.at(-2).caption);
    assert.equal(biaCfg.published_count, 0);
    assert.equal(biaCfg.enabled, false);
    await p.getByText("Gerenciar publicações da Bia", { exact: true }).click();
    const item = p
      .locator(".biaManagedPost")
      .filter({ hasText: biaPosts.at(-1).caption });
    const countBeforeDelete = biaPosts.length;
    await item.getByRole("button", { name: "Excluir publicação" }).click();
    await item.getByRole("button", { name: "Cancelar" }).click();
    assert.equal(biaPosts.length, countBeforeDelete);
    await item.getByRole("button", { name: "Excluir publicação" }).click();
    await item.getByRole("button", { name: "Confirmar exclusão" }).click();
    await item.waitFor({ state: "detached" });
    assert.equal(biaPosts.length, countBeforeDelete - 1);
    assert.equal(biaCfg.published_count, 0);
    await p.goto(root);
    const feedBia = p
      .locator("article.guide")
      .filter({ hasText: biaPosts[0].caption });
    await feedBia.getByRole("button", { name: "Excluir publicação" }).click();
    await feedBia.getByRole("button", { name: "Confirmar exclusão" }).click();
    await feedBia.waitFor({ state: "detached" });
    assert.equal(biaPosts.length, countBeforeDelete - 2);
    await p.goto(root + "/painel");
    await p.getByRole("button", { name: "Bia IA", exact: true }).click();
    await p.getByRole("button", { name: "Limpar testes" }).click();
    await p.getByRole("button", { name: "Confirmar limpeza" }).click();
    await p
      .getByText("Testes da Bia apagados e automação desativada.")
      .waitFor();
    assert.equal(biaPosts.length, 0);
    assert.equal(biaCfg.enabled, false);
    assert.deepEqual(adm.errors, []);
    assert.deepEqual(normal.errors, []);
    console.log(
      "OK: mobile ADM Bia save, publish, test label, following excluded, non-admin hidden, clear confirmation",
    );
  } finally {
    await p.close();
    await normal.page.close();
  }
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
    await testStoryIntegration(browser, root);
    await testBia(browser, root);
    await testClips(browser, root);
    const cap = await contextFor(browser, ids.captain);
    const p = cap.page;
    await p.goto(root);
    const near = p.getByRole("link", { name: /Encontrar atletas disponíveis/ });
    await near.waitFor();
    assert.match(await near.innerText(), /Até 50 km de Tatuí/);
    await near.click();
    await p.getByRole("heading", { name: "Jogadores", exact: true }).waitFor();
    assert.equal(new URL(p.url()).searchParams.get("radius"), "50");
    assert.equal(new URL(p.url()).searchParams.get("available"), "1");
    assert.equal(new URL(p.url()).searchParams.get("city"), "Tatuí");
    await p.locator(".directoryPlayer").waitFor();
    assert.equal(await p.locator(".directoryPlayer").count(), 1);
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
    for (const removed of ["Enquadramento", "Filtro", "Marcar time"])
      assert.equal(await p.getByLabel(removed, { exact: true }).count(), 0);
    assert.equal(
      await p.getByRole("button", { name: "Feed", exact: true }).count(),
      1,
    );
    assert.equal(
      await p.getByRole("button", { name: "Story", exact: true }).count(),
      1,
    );
    await p
      .getByPlaceholder("Ex.: Golaço no último minuto")
      .fill("Treino de hoje");
    const legend = p.getByLabel("Legenda da publicação");
    await legend.fill("Publicação fictícia do time @at");
    await p
      .getByRole("group", { name: "Sugestões de menção" })
      .getByRole("button", { name: /Atleta Teste/ })
      .click();
    await p.getByRole("button", { name: "Mencionar jogador ou time" }).click();
    await p
      .getByRole("group", { name: "Sugestões de menção" })
      .getByRole("button", { name: /União Teste/ })
      .click();
    assert.equal(
      await legend.inputValue(),
      "Publicação fictícia do time @atleta @time:uniao-teste ",
    );
    await p
      .locator("main")
      .getByRole("button", { name: "Publicar", exact: true })
      .click();
    await p
      .locator("main .post")
      .first()
      .getByRole("link", { name: "@atleta", exact: true })
      .waitFor();
    await p
      .locator("main .post")
      .first()
      .getByRole("link", { name: "@uniao-teste", exact: true })
      .waitFor();
    assert.equal(posts.length, 1);
    assert.equal(posts[0].publisher, ids.team);
    assert.equal(posts[0].slides.length, 1);
    const canvas = p.locator(".mediaCanvas").first();
    await canvas.scrollIntoViewIfNeeded();
    await canvas.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: 240, clientY: 150 }],
    });
    await canvas.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 1, clientX: 40, clientY: 150 }],
    });
    await p
      .locator(".slideDots [aria-current=true][aria-label='Ver mídia 2']")
      .waitFor();
    await p.getByLabel("Ver mídia 1").click();
    assert.equal(posts[0].design.filter, "Original");
    assert.equal(posts[0].design.ratio, "original");
    assert.equal(uploads.length, 2);
    await p
      .locator("main")
      .getByRole("link", { name: "Editar", exact: true })
      .click();
    await p.getByRole("heading", { name: "Editar publicação" }).waitFor();
    assert.equal(
      await p.getByLabel("Legenda da publicação").inputValue(),
      "Publicação fictícia do time @atleta @time:uniao-teste ",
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
    await p.getByText("Fazer proposta", { exact: true }).click();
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
    await a.goto(root);
    await a.getByRole("link", { name: /Disponibilidade e cachê/ }).waitFor();
    await a
      .getByRole("link", { name: /Minhas propostas.*1 proposta recebida/ })
      .click();
    await a.getByRole("button", { name: "Aceitar proposta" }).click();
    await a.getByText("Nenhuma proposta no momento").waitFor();
    assert.equal(calls.filter((x) => x.op === "join").length, 1);
    assert(
      members.some((x) => x.player === ids.athlete && x.team === ids.team),
    );
    // The public profile rate can change, but the agreed amount stays private.
    profiles[1].fee_cents = 12000;
    await a.goto(root + "/atleta/atleta?aba=ficha");
    const privatePanel = a.getByLabel("Condições privadas do contrato");
    await privatePanel
      .getByText("Teste local, 80 reais por partida.")
      .waitFor();
    assert.match(await privatePanel.innerText(), /80,00/);
    assert.match(await a.locator(".player").innerText(), /120,00/);
    await p.goto(root + "/painel");
    await p.getByRole("button", { name: "Contratos" }).click();
    await p.locator("summary").filter({ hasText: "Atleta Teste" }).click();
    await p.getByText("Teste local, 80 reais por partida.").waitFor();
    assert.match(
      await p.getByLabel("Condições privadas do contrato").innerText(),
      /80,00/,
    );
    const count = dealReads.length;
    const guest = await contextFor(browser);
    await guest.page.goto(root + "/atleta/atleta?aba=ficha");
    await guest.page.getByText("Contrato com o time").waitFor();
    assert.equal(
      await guest.page.getByLabel("Condições privadas do contrato").count(),
      0,
    );
    profiles.push({
      ...base,
      id: ids.outsider,
      username: "outro",
      name: "Outro teste",
      city: "Tatuí",
      fee_cents: null,
    });
    const other = await contextFor(browser, ids.outsider);
    await other.page.goto(root + "/atleta/atleta?aba=ficha");
    await other.page.getByText("Contrato com o time").waitFor();
    assert.equal(
      await other.page.getByLabel("Condições privadas do contrato").count(),
      0,
    );
    assert.equal(dealReads.length, count);
    assert.equal(
      cap.errors.length +
        athlete.errors.length +
        guest.errors.length +
        other.errors.length,
      0,
    );
    console.log(
      "OK: nearby shortcuts, captain mobile menu, team switch, carousel/reorder, post/edit/share, recruitment, proposal at R$80, athlete accepts, private agreed terms visible only to athlete/captain",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
