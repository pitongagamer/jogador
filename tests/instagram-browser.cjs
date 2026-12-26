const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");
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
      acceptDownloads: true,
    });
    await page.addInitScript(() => {
      window.shared = null;
      Object.defineProperty(navigator, "canShare", {
        value: (x) => Array.isArray(x.files) && x.files[0].type === "image/png",
      });
      Object.defineProperty(navigator, "share", {
        value: async (x) => {
          window.shared = {
            name: x.files[0].name,
            type: x.files[0].type,
            size: x.files[0].size,
            text: x.text,
          };
        },
      });
    });
    await page.goto(
      (process.env.JOGADOR_TEST_URL || "http://127.0.0.1:4173") +
        "/tests/instagram-fixture.html",
    );
    await page
      .getByRole("button", { name: "Compartilhar no Instagram" })
      .click();
    const image = page.getByAltText(
      "Prévia da imagem de Bia Reis para Instagram",
    );
    await image.waitFor();
    await page.waitForFunction(
      () =>
        document.querySelector(".instaSharePreview img")?.naturalWidth === 1080,
    );
    assert.equal(await image.evaluate((x) => x.naturalHeight), 1920);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.getByRole("button", { name: "Compartilhar imagem" }).click();
    assert.equal(
      await page.evaluate(() => window.shared.name),
      "jogador-story.png",
    );
    assert.equal(await page.evaluate(() => window.shared.type), "image/png");
    assert.ok((await page.evaluate(() => window.shared.size)) > 20000);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Baixar imagem" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), "jogador-story.png");
    const path = await download.path(),
      png = fs.readFileSync(path);
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1920);
    if (process.env.INSTA_CARD_PATH)
      fs.copyFileSync(path, process.env.INSTA_CARD_PATH);
    await page.getByRole("button", { name: /Feed/ }).click();
    await page.waitForFunction(
      () =>
        document.querySelector(".instaSharePreview img")?.naturalHeight ===
        1350,
    );
    await page.getByLabel("Imagem do post").selectOption("1");
    await page.waitForFunction(
      () =>
        document
          .querySelector(".instaSharePreview")
          .getAttribute("aria-busy") === "false",
    );
    assert.equal(await image.evaluate((x) => x.naturalHeight), 1350);
    await page.getByLabel("Imagem do post").selectOption("2");
    await page.getByText(/Mídia indisponível/).waitFor();
    assert.equal(await image.evaluate((x) => x.naturalHeight), 1350);
    assert.ok(await page.getByText(/não publica automaticamente/).isVisible());
    if (process.env.INSTA_SCREENSHOT_PATH)
      await page.screenshot({ path: process.env.INSTA_SCREENSHOT_PATH });
    await page.getByRole("button", { name: "Fechar compartilhamento" }).click();
    assert.equal(await page.getByRole("dialog").count(), 0);
    assert.equal(
      await page
        .getByRole("button", { name: "Compartilhar no Instagram" })
        .evaluate((x) => document.activeElement === x),
      true,
    );
    const desktop = await browser.newPage({
      viewport: { width: 1000, height: 850 },
      acceptDownloads: true,
    });
    await desktop.addInitScript(() => {
      Object.defineProperty(navigator, "canShare", { value: () => false });
    });
    await desktop.goto(
      (process.env.JOGADOR_TEST_URL || "http://127.0.0.1:4173") +
        "/tests/instagram-fixture.html?clip=1",
    );
    await desktop
      .getByRole("button", { name: "Compartilhar no Instagram" })
      .click();
    await desktop
      .getByAltText("Prévia da imagem de Bia Reis para Instagram")
      .waitFor();
    assert.equal(
      await desktop
        .getByRole("button", { name: "Compartilhar imagem" })
        .count(),
      0,
    );
    assert.ok(
      await desktop.getByRole("link", { name: "Baixar imagem" }).isVisible(),
    );
    assert.equal(
      await desktop
        .locator(".instaShareDialog")
        .evaluate((x) => x.parentElement === document.body),
      true,
    );
    await desktop
      .getByRole("button", { name: "Fechar compartilhamento" })
      .click();
    assert.ok(
      await desktop
        .getByRole("dialog", { name: "Vídeo em tela cheia" })
        .isVisible(),
    );
    console.log(
      "OK: desktop fallback without file Web Share, portal from clip dialog, parent dialog preserved",
    );
    console.log(
      "OK: mobile Instagram PNG story/feed, selected video/photo, share file mock, download, media failure fallback, close and focus",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
