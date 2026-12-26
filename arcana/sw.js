// Service worker: lets the game install on a phone and keep working briefly offline.
// Network first (so updates always arrive), cache as the fallback. The API is never cached.
const CACHE = "arcana-v27";
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  // the open world needs the server. Without internet its pages say so in plain words instead of showing the browser's error
  if (r.mode === "navigate" && /^\/(v2|world)\//.test(u.pathname)) { e.respondWith(fetch(r).catch(() => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ARCANA AI</title><body style="margin:0;height:100vh;display:grid;place-content:center;justify-items:center;gap:14px;text-align:center;background:#0a0c11;color:#fff;font:18px system-ui;padding:20px"><h1 style="margin:0">No internet</h1><p style="margin:0">ARCANA AI needs a connection. Your place is saved.</p><button onclick="location.reload()" style="padding:12px 26px;font:600 18px system-ui;background:#ffc65c;border:0;border-radius:4px">Try again</button>', { headers: { "Content-Type": "text/html; charset=utf-8" } }))); return; }
  if (r.method !== "GET" || u.pathname.startsWith("/api/") || u.pathname.startsWith("/world/") || u.pathname.startsWith("/v2/")) return;   // the open world always loads fresh: mixing old and new files breaks it
  // pages: the fresh copy when the server answers within 3.5 s, else the saved copy (the free server can take ~50 s to wake up)
  if (r.mode === "navigate" || u.origin === location.origin) {
    const net = fetch(r).then((res) => { if (res.ok) { const c2 = res.clone(); caches.open(CACHE).then((c) => c.put(r, c2)); } return res; });
    e.respondWith(Promise.race([net.catch(() => null), new Promise((ok) => setTimeout(() => ok(null), 3500))])
      .then((res) => res || caches.match(r, { ignoreSearch: true }).then((hit) => hit || net)));
    return;
  }
  e.respondWith(fetch(r).then((res) => { if (res.ok && (u.origin === location.origin || /cdn\.jsdelivr|fonts\.(googleapis|gstatic)/.test(u.hostname))) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); } return res; }).catch(() => caches.match(r)));
});
