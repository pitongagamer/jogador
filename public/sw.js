self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open("j1").then((c) => c.addAll(["/icon.svg", "/offline.html"])),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== "GET") return;
  if (e.request.mode === "navigate")
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
  else if (u.pathname.startsWith("/assets/"))
    e.respondWith(
      caches.open("j1").then(async (c) => {
        let r = await c.match(e.request);
        if (r) return r;
        r = await fetch(e.request);
        if (r.ok) await c.put(e.request, r.clone());
        return r;
      }),
    );
});
