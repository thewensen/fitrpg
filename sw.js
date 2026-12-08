// Iron Ledger offline support: network first for the app's own files (always fresh when online),
// cached copy when offline. Fonts are cached once. Supabase requests are never touched.
const C = "il-v24";
const SHELL = ["./", "index.html", "manifest.webmanifest", "logo.svg", "icon.png", "apple-touch-icon.png", "js/core.js", "js/exinfo.js", "js/exlib.js", "js/intervals.js", "js/main.js", "js/onboard.js", "js/plans.js", "js/program.js", "js/store.js", "js/theme.js", "js/tour.js", "js/train.js", "js/vendor/591.supabase.js", "js/vendor/supabase.js", "css/app.css", "css/fitrpg.css", "css/glass.css", "css/telemetry.css"];
self.addEventListener("install", e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => { })); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  if (u.origin === location.origin) {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })
      .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === "navigate" ? caches.match("index.html") : Response.error()))));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); return res; })));
  }
});
