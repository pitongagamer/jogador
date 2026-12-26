const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async () => {
  const launch = {};
  if (process.env.JOGADOR_TEST_CHROMIUM)
    launch.executablePath = process.env.JOGADOR_TEST_CHROMIUM;
  if (process.env.JOGADOR_TEST_NO_SANDBOX === "1")
    launch.args = ["--no-sandbox"];
  const browser = await chromium.launch(launch);
  try {
    const page = await browser.newPage({
      viewport: { width: 360, height: 800 },
      isMobile: true,
      hasTouch: true,
    });
    const root = process.env.JOGADOR_TEST_URL || "http://127.0.0.1:4173";
    const fixture = root + "/tests/career-fixture.html";
    let data = {
      available: true,
      editable: true,
      is_public: false,
      entries: [],
      registered: [
        {
          id: "official",
          team_id: "22222222-2222-4222-8222-222222222222",
          club_name: "Clube Oficial",
          start_year: 2024,
          start_month: 2,
          end_year: null,
          games: 8,
          goals: 1,
          assists: 3,
          role: "Atleta",
        },
      ],
    };
    let calls = 0;
    await page.route(
      "https://zierjtacgmampicregxt.supabase.co/**",
      async (route) => {
        const req = route.request();
        const reply = (body) =>
          route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: {
              "access-control-allow-origin": "*",
              "access-control-allow-headers": "*",
              "access-control-allow-methods": "GET,POST,OPTIONS",
            },
            body: JSON.stringify(body),
          });
        if (req.method() === "OPTIONS") return reply({});
        if (req.url().endsWith("/career_history")) {
          calls++;
          return reply(data);
        }
        if (req.url().endsWith("/career_manage")) {
          calls++;
          const args = req.postDataJSON();
          if (args.p_action === "create")
            data.entries.push({ ...args.p_data, id: "new" });
          if (args.p_action === "update")
            data.entries = data.entries.map((x) =>
              x.id === args.p_entry ? { ...args.p_data, id: x.id } : x,
            );
          if (args.p_action === "remove")
            data.entries = data.entries.filter((x) => x.id !== args.p_entry);
          if (args.p_action === "visibility")
            data.is_public = args.p_data.public;
          return reply(data);
        }
        return reply([]);
      },
    );
    await page.goto(fixture + "?plan=FREE");
    await page.getByText("Sua carreira merece ser lembrada").waitFor();
    assert.equal(calls, 0);
    assert.equal(
      await page
        .getByRole("link", { name: "Conhecer Jogador Pro" })
        .getAttribute("href"),
      "/pro",
    );
    await page.goto(fixture + "?plan=ADM");
    await page
      .getByRole("heading", { name: "Histórico de carreira" })
      .waitFor();
    await page
      .getByRole("button", { name: "Adicionar clube", exact: true })
      .click();
    await page.getByLabel("Nome do clube").fill("União Teste");
    await page.getByLabel("Ano de entrada").fill("2020");
    await page.getByLabel("Ainda jogo neste clube").uncheck();
    await page.getByLabel("Ano de saída").fill("2023");
    await page.getByLabel("Temporada (opcional)").fill("2020/23");
    await page.getByLabel("Jogos (opcional)").fill("10");
    await page.getByLabel("Gols (opcional)").fill("0");
    await page.getByRole("button", { name: "Salvar período" }).click();
    await page.getByRole("heading", { name: "União Teste" }).waitFor();
    const entry = page.locator(".careerRow").filter({ hasText: "União Teste" });
    assert.match(await entry.innerText(), /2020 — 2023/);
    assert.match(await entry.innerText(), /Autodeclarado/);
    assert.match(await entry.locator(".careerStats").innerText(), /10/);
    assert.match(await entry.locator(".careerStats").innerText(), /—/);
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await page.getByLabel("Jogos (opcional)").fill("12");
    await page.getByRole("button", { name: "Salvar período" }).click();
    await page.waitForFunction(() =>
      document
        .querySelector(".careerRow .careerStats")
        ?.innerText.includes("12"),
    );
    await page.getByRole("button", { name: "Publicar histórico" }).click();
    await page.getByText("Histórico público", { exact: true }).waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    if (process.env.CAREER_SCREENSHOT_PATH)
      await page.screenshot({
        path: process.env.CAREER_SCREENSHOT_PATH,
        fullPage: true,
      });
    await page
      .getByRole("button", { name: "Excluir período de União Teste" })
      .click();
    await page.getByRole("button", { name: "Confirmar exclusão" }).click();
    await page.getByText("Nenhum clube adicionado").waitFor();
    assert.ok(await page.getByText("Registrado no Jogador").isVisible());
    data.editable = false;
    await page.goto(fixture + "?guest=1");
    await page
      .getByRole("heading", { name: "Histórico de carreira" })
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Adicionar clube", exact: true })
        .count(),
      0,
    );
    data = { available: false, editable: false, entries: [], registered: [] };
    await page.goto(fixture + "?guest=1");
    await page.getByText("Histórico não disponível").waitFor();
    console.log(
      "OK: mobile Career, Free no data fetch, ADM CRUD, zero vs unspecified, actual records, public opt-in, private visitor gate, no overflow (mock)",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
