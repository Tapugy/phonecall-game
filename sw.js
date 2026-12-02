// Network-first service worker: updates load immediately, offline still works.
const CACHE = "blind-cartographers-v5";
const PRECACHE = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./icon.svg",
  "./config.js",
  "./src/main.js",
  "./src/ui.js",
  "./src/net.js",
  "./src/rng.js",
  "./src/dungeon.js",
  "./src/render.js",
  "./src/input.js",
  "./src/game.js",
  "./src/tutorial.js",
  "./src/audio.js",
  "./src/sprites.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Never intercept cross-origin (Supabase, etc.).
  if (url.origin !== self.location.origin) return;

  // Network-first, fall back to cache (then index for navigations).
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined))
      )
  );
});