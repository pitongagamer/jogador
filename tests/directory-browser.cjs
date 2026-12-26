const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async () => {
  const launch = {};
  if (process.env.JOGADOR_TEST_CHROMIUM)
    launch.executablePath = process.env.JOGADOR_TEST_CHROMIUM;
  if (process.env.JOGADOR_TEST_NO_SANDBOX === "1")
    launch.args = ["--no-sandbox"];
  const browser = await chromium.launch(launch);
  const base = {
    age: 24,
    height: 180,
    dominant: "Direito",
    sport: "Futebol",
    pos: "Meia",
    secondary: ["Volante"],
    availability: "Disponível",
    uf: "SP",
    games: 10,
    wins: 7,
    goals: 5,
    assists: 4,
    cards: 1,
    fair: 9,
    following: 0,
    followers: 0,
  };
  const profiles = [
    {
      ...base,
      id: "p1",
      username: "joao",
      name: "João Tatuí",
      city: "Tatuí",
      fee_cents: 0,
      worth: 3000,
      market_unlocked: true,
    },
    {
      ...base,
      id: "p2",
      username: "bruno",
      name: "Bruno Boituva",
      city: "Boituva",
      fee_cents: 10000,
      worth: 2000,
      market_unlocked: true,
    },
    {
      ...base,
      id: "p3",
      username: "carlos",
      name: "Carlos Sorocaba",
      city: "Sorocaba",
      fee_cents: null,
      worth: 4000,
      market_unlocked: true,
    },
    {
      ...base,
      id: "p4",
      username: "davi",
      name: "Davi Campinas",
      city: "Campinas",
      fee_cents: 10000,
      worth: 5000,
      market_unlocked: true,
    },
  ];
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error("PAGE ERROR:", e.message);
    });
    await page.route(
      "https://zierjtacgmampicregxt.supabase.co/**",
      async (r) => {
        const path = new URL(r.request().url()).pathname;
        const name = path.split("/").pop();
        const list = name === "player_directory" ? profiles : [];
        await r.fulfill({
          status: 200,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
          },
          body: JSON.stringify(list),
        });
      },
    );
    await page.goto(
      (process.env.JOGADOR_TEST_URL || "http://127.0.0.1:4173") + "/jogadores",
    );
    await page
      .getByRole("heading", { name: "Jogadores", exact: true })
      .waitFor();
    assert.equal(await page.locator(".directoryPlayer").count(), 4);
    assert.equal(
      await page.locator("footer a").filter({ hasText: "Jogadores" }).count(),
      1,
    );
    await page.getByLabel("UF", { exact: true }).selectOption("SP");
    await page.getByLabel("Cidade", { exact: true }).fill("Tatuí");
    assert.equal(await page.locator(".directoryPlayer").count(), 1);
    await page.getByLabel("Raio em quilômetros").selectOption("25");
    await page.getByText("Referência: Tatuí / SP").waitFor();
    assert.equal(await page.locator(".directoryPlayer").count(), 2);
    assert.match(
      await page.locator(".directoryPlayer").first().innerText(),
      /João Tatuí/,
    );
    assert.match(
      await page.locator(".directoryPlayer").nth(1).innerText(),
      /Bruno Boituva/,
    );
    await page.getByLabel("Cachê", { exact: true }).selectOption("free");
    assert.equal(await page.locator(".directoryPlayer").count(), 1);
    assert.match(
      await page.locator(".directoryPlayer").first().innerText(),
      /Grátis/,
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );

    await page.getByRole("link", { name: "Ver ficha" }).click();
    await page
      .getByRole("heading", { name: "João Tatuí", exact: true })
      .waitFor();
    assert.match(page.url(), /atleta\/joao/);
    await page.goBack();
    await page
      .getByRole("heading", { name: "Jogadores", exact: true })
      .waitFor();
    await page.getByText("Referência: Tatuí / SP").waitFor();
    assert.equal(
      await page.getByLabel("Cachê", { exact: true }).inputValue(),
      "free",
    );
    assert.equal(await page.locator(".directoryPlayer").count(), 1);
    await page.getByRole("button", { name: "Limpar", exact: true }).click();
    await page.setViewportSize({ width: 1280, height: 850 });
    assert.equal(await page.locator(".directoryPlayer").count(), 4);
    assert.equal(
      await page
        .getByRole("navigation")
        .getByRole("link", { name: "Jogadores" })
        .isVisible(),
      true,
    );
    assert.equal(errors.length, 0, JSON.stringify(errors));
    console.log(
      "OK: mobile directory, city Tatuí + 25km (Boituva), free fee, profile navigation, desktop, no overflow or JS errors; Supabase mocked",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
