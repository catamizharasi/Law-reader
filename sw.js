// Law Reader offline support: the app shell is cached on install; data files are cached
// the first time they are opened and refreshed in the background on later visits.
const SHELL = "lr-shell-v1", DATA = "lr-data";
const SHELL_FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "data/catalog.json", "data/bytes.json"];
self.addEventListener("install", e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("lr-shell") && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("message", e => {
  if (e.data && e.data.type === "cache-all") {
    e.waitUntil((async () => {
      const cat = await (await fetch("data/catalog.json", {cache: "no-store"})).json();
      const files = ["data/catalog.json", "data/bytes.json"];
      for (const g of cat.groups) for (const l of g.laws) { files.push(`data/${l.key}.json`, `data/${l.key}-docs.json`); if (l.cases) files.push(`data/${l.key}-cases.json`); }
      const c = await caches.open(DATA); let done = 0;
      for (const f of files) { try { const r = await fetch(f, {cache: "no-store"}); if (r.ok) await c.put(f, r); } catch (_) {} done++;
        (await self.clients.matchAll()).forEach(cl => cl.postMessage({type: "cache-progress", done, total: files.length})); }
    })());
  }
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const isData = url.pathname.includes("/data/");
  e.respondWith((async () => {
    const cache = await caches.open(isData ? DATA : SHELL);
    const key = isData ? "data/" + url.pathname.split("/data/")[1] : e.request;
    const hit = await cache.match(key) || await caches.match(e.request);
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(key, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response("Offline and not saved yet", {status: 503});
  })());
});
