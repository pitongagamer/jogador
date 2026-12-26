import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const origin = "https://jogador.test";
const listeners = new Map(),
  stores = new Map();
const resolve = (request) =>
  new URL(typeof request === "string" ? request : request.url, origin).href;
const fakeResponse = (url) => ({
  url,
  ok: true,
  type: "basic",
  clone() {
    return fakeResponse(url);
  },
});
function makeCache() {
  const map = new Map();
  return {
    map,
    async addAll(paths) {
      for (const path of paths)
        map.set(resolve(path), fakeResponse(resolve(path)));
    },
    async keys() {
      return [...map.keys()].map((url) => ({ url }));
    },
    async match(request) {
      return map.get(resolve(request));
    },
    async put(request, response) {
      map.set(resolve(request), response);
    },
    async delete(request) {
      return map.delete(resolve(request));
    },
  };
}
stores.set("j1", makeCache());
stores.set("jogador-v0", makeCache());
stores.set("unrelated", makeCache());
let offline = false,
  network = 0,
  cacheUnavailable = false,
  claimed = false;
const caches = {
  async open(name) {
    if (cacheUnavailable) throw Error("cache unavailable");
    if (!stores.has(name)) stores.set(name, makeCache());
    return stores.get(name);
  },
  async keys() {
    return [...stores.keys()];
  },
  async delete(name) {
    return stores.delete(name);
  },
};
const self = {
  location: { origin },
  clients: {
    async claim() {
      claimed = true;
    },
  },
  addEventListener(type, cb) {
    listeners.set(type, cb);
  },
};
vm.runInNewContext(readFileSync("public/sw.js", "utf8"), {
  self,
  caches,
  URL,
  Response,
  fetch: async (req) => {
    network++;
    if (offline) throw Error("offline");
    return fakeResponse(resolve(req));
  },
});
async function life(type) {
  let promise;
  listeners.get(type)({
    waitUntil(p) {
      promise = p;
    },
  });
  await promise;
}
function request(path, { method = "GET", mode = "cors" } = {}) {
  let result;
  listeners.get("fetch")({
    request: { url: resolve(path), method, mode },
    respondWith(p) {
      result = p;
    },
  });
  return result;
}
await life("install");
assert(stores.get("jogador-v2").map.has(origin + "/offline.html"));
await life("activate");
assert(claimed);
assert(!stores.has("j1"));
assert(!stores.has("jogador-v0"));
assert(stores.has("unrelated"));
assert.equal(request("https://app.supabase.test/rest/v1/profiles"), undefined);
assert.equal(request("/api/private"), undefined);
assert.equal(request("/assets/file.js", { method: "POST" }), undefined);
const before = network;
await request("/assets/build.js");
await request("/assets/build.js");
assert.equal(network, before + 1);
for (let i = 0; i < 55; i++) await request("/assets/chunk-" + i + ".js");
assert.equal(
  [...stores.get("jogador-v2").map.keys()].filter((u) => u.includes("/assets/"))
    .length,
  48,
);
assert(stores.get("jogador-v2").map.has(origin + "/offline.html"));
cacheUnavailable = true;
await request("/assets/uncached.js");
cacheUnavailable = false;
offline = true;
const shell = await request("/atleta/fixture", { mode: "navigate" });
assert.equal(shell.url, origin + "/offline.html");
console.log(
  "OK: PWA cache bounded, obsolete caches cleared, private/API bypassed, offline shell and network fallback",
);
let notice,opened;
self.registration={showNotification:async(title,options)=>{notice={title,options};}};
await life("push");
assert.equal(notice.title,"Jogador");
assert.equal(notice.options.data.path,"/avisos");
assert.match(notice.options.body,/novas interações/);
self.clients.matchAll=async()=>[];
self.clients.openWindow=async(path)=>{opened=path};
let click;
listeners.get("notificationclick")({notification:{close(){}},waitUntil(p){click=p}});
await click;
assert.equal(opened,"/avisos");
console.log("OK: generic push notification and safe navigation");
