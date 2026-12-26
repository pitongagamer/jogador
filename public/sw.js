// Cache only same-origin immutable build assets and an offline shell.
// Never cache API responses, player details, chat, or uploaded media.
const CACHE = "jogador-v2";
const MAX_ASSETS = 48;
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(["/icon.svg", "/offline.html"])),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name !== CACHE && (name === "j1" || name.startsWith("jogador-v")))
          await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET")
    return;
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const cache = await caches.open(CACHE);
        const page = await cache.match("/offline.html");
        if (!page) return Response.error();
        // Pages redirects /offline.html to /offline. Navigation fallback must not carry a redirect.
        return page.redirected
          ? new Response(page.body, { headers: { "Content-Type": "text/html; charset=utf-8" } })
          : page;
      }),
    );
    return;
  }
  if (url.pathname === "/icon.svg") {
    event.respondWith(
      caches.open(CACHE).then(
        async (cache) =>
          (await cache.match(event.request)) || fetch(event.request),
        () => fetch(event.request),
      ),
    );
    return;
  }
  if (
    !url.pathname.startsWith("/assets/") ||
    !/\.(js|css|woff2?)$/.test(url.pathname)
  )
    return;
  event.respondWith(
    (async () => {
      let cache;
      try {
        cache = await caches.open(CACHE);
        const existing = await cache.match(event.request);
        if (existing) return existing;
      } catch {
        return fetch(event.request);
      }
      const response = await fetch(event.request);
      if (response.ok && response.type === "basic") {
        try {
          await cache.put(event.request, response.clone());
          const keys = (await cache.keys()).filter((key) =>
            new URL(key.url).pathname.startsWith("/assets/"),
          );
          while (keys.length > MAX_ASSETS) await cache.delete(keys.shift());
        } catch {
          /* Running out of cache space must not block the app. */
        }
      }
      return response;
    })(),
  );
});

// Generic notification: no actor name, message, or other private data on lock screen.
self.addEventListener("push", event => {
  event.waitUntil(self.registration.showNotification("Jogador", {
    body:"Você tem novas interações. Abra o Jogador para ver.",
    icon:"/icon.svg",tag:"jogador-interactions",data:{path:"/avisos"}
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async()=>{
    const path = "/avisos";
    const windows = await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for (const client of windows) {
      if(new URL(client.url).origin===self.location.origin) {
        await client.navigate(path); await client.focus(); return;
      }
    }
    await self.clients.openWindow(path);
  })());
});
