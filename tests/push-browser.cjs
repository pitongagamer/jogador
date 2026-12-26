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
    const id = "11111111-1111-4111-8111-111111111111";
    const user = {
      id,
      aud: "authenticated",
      role: "authenticated",
      email: "fixture@example.invalid",
      app_metadata: {},
      user_metadata: {},
    };
    const exp = Math.floor(Date.now() / 1000) + 7200;
    const session = {
      access_token:
        "eyJhbGciOiJIUzI1NiJ9." +
        Buffer.from(
          JSON.stringify({ sub: id, role: "authenticated", exp }),
        ).toString("base64url") +
        ".fixture",
      refresh_token: "fixture",
      expires_at: exp,
      expires_in: 7200,
      token_type: "bearer",
      user,
    };
    await page.addInitScript(
      ({ session }) => {
        localStorage.setItem(
          "sb-zierjtacgmampicregxt-auth-token",
          JSON.stringify(session),
        );
        window.requests = 0;
        window.subscriptions = 0;
        window.PushManager = function () {};
        Object.defineProperty(window, "Notification", {
          value: {
            permission: "default",
            requestPermission: async () => {
              window.requests++;
              return window.requests === 1 ? "denied" : "granted";
            },
          },
        });
        let sub = null;
        const reg = {
          pushManager: {
            getSubscription: async () => sub,
            subscribe: async () => {
              window.subscriptions++;
              return (sub = {
                endpoint: "https://fcm.googleapis.com/fcm/send/abc",
                toJSON: () => ({
                  keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) },
                }),
                unsubscribe: async () => {
                  sub = null;
                  return true;
                },
              });
            },
          },
        };
        Object.defineProperty(navigator, "serviceWorker", {
          value: {
            getRegistration: async () => reg,
            ready: Promise.resolve(reg),
            register: async () => reg,
          },
        });
      },
      { session },
    );
    let registered = false,
      changes = [];
    await page.route("**/api/push", (r) =>
      r.fulfill({ json: { enabled: true, key: "AA" } }),
    );
    await page.routeWebSocket(
      "wss://zierjtacgmampicregxt.supabase.co/**",
      (ws) => ws.close(),
    );
    await page.route(
      "https://zierjtacgmampicregxt.supabase.co/**",
      async (r) => {
        const req = r.request(),
          table = new URL(req.url()).pathname.split("/").pop();
        let data = [];
        if (req.method() === "OPTIONS") data = {};
        else if (table === "user") data = user;
        else if (table === "my_plan") data = "FREE";
        else if (table === "player_directory")
          data = [
            {
              id,
              name: "Teste",
              username: "teste",
              city: "Tatuí",
              uf: "SP",
              sport: "Futebol",
              pos: "Meia",
              secondary: [],
              age: 24,
              height: 178,
              availability: "Livre",
              dominant: "Direito",
              games: 0,
              wins: 0,
              goals: 0,
              assists: 0,
              fair: 10,
              worth: 1000,
            },
          ];
        else if (table === "push_device") {
          const args = req.postDataJSON();
          changes.push(args.action);
          if (args.action === "register") registered = true;
          if (args.action === "remove") registered = false;
          data = args.action === "check" ? registered : true;
        }
        await r.fulfill({
          status: 200,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "GET,POST,OPTIONS",
          },
          body: JSON.stringify(data),
        });
      },
    );
    await page.goto(
      (process.env.JOGADOR_TEST_URL || "http://127.0.0.1:4173") + "/avisos",
    );
    const button = page.getByRole("button", { name: "Ativar notificações" });
    await button.waitFor();
    assert.equal(await page.evaluate(() => window.requests), 0);
    await button.click();
    await page.getByText(/Permissão não concedida/).waitFor();
    assert.equal(registered, false);
    await button.click();
    await page.getByText("Notificações ativadas neste aparelho.").waitFor();
    assert.equal(registered, true);
    assert.equal(await page.evaluate(() => window.subscriptions), 1);
    await page
      .getByRole("button", { name: "Desativar neste aparelho" })
      .click();
    await page.getByText("Notificações desativadas neste aparelho.").waitFor();
    assert.deepEqual(changes, ["register", "remove"]);
    assert.equal(registered, false);
    console.log(
      "OK: phone Notifications route, no unsolicited permission, denial, opt-in and unsubscribe (mocked)",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
