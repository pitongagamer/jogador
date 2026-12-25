const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async () => {
  const launch = {};
  if (process.env.JOGADOR_TEST_CHROMIUM)
    launch.executablePath = process.env.JOGADOR_TEST_CHROMIUM;
  if (process.env.JOGADOR_TEST_NO_SANDBOX === "1")
    launch.args = ["--no-sandbox"];
  const browser = await chromium.launch(launch);
  const root = process.env.JOGADOR_TEST_URL || "http://127.0.0.1:4173";
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.route("https://zierjtacgmampicregxt.supabase.co/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
        },
        body: "[]",
      }),
    );
    await page.goto(root + "/jogadores");
    await page
      .getByRole("heading", { name: "Jogadores", exact: true })
      .waitFor();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const caches = await page.evaluate(() => window.caches.keys());
    assert(caches.includes("jogador-v2"));
    await context.setOffline(true);
    await page.goto(root + "/jogadores?city=Tatu%C3%AD");
    await page.getByRole("heading", { name: "Você está offline" }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("city"), "Tatuí");
    await context.setOffline(false);
    await page.getByRole("button", { name: "Tentar novamente" }).click();
    await page
      .getByRole("heading", { name: "Jogadores", exact: true })
      .waitFor();
    assert.equal(
      await page.getByLabel("Cidade", { exact: true }).inputValue(),
      "Tatuí",
    );
    await context.close();
    console.log(
      "OK: production PWA installed, offline navigation, reconnect and retry preserves city search",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
