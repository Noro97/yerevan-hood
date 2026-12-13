// Yerevan Hood Service Worker — enables standalone PWA installation and offline
// fallback without breaking live updates, Studio saves, or WebRTC phone signaling.
const CACHE_NAME = "yerevan-hood-v12";
const CORE_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/textures/ui/logo.png",
  "./assets/textures/manifest.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(CORE_SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isCacheablePixiCdn(url) {
  return url.origin === "https://cdn.jsdelivr.net" && url.pathname.startsWith("/npm/pixi.js@");
}

function isBypassPath(pathname) {
  return pathname.startsWith("/__studio/")
    || pathname === "/health"
    || pathname === "/pair"
    || pathname === "/ws";
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  // Never intercept third-party signaling (ntfy.sh, WebTorrent trackers) or local studio endpoints.
  if (sameOrigin && isBypassPath(url.pathname)) return;
  if (!sameOrigin && !isCacheablePixiCdn(url)) return;

  // Version-pinned PixiJS CDN bundle: cache-first for fast startup & offline play.
  if (!sameOrigin) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      }),
    );
    return;
  }

  // Same-origin game code & assets: network-first so updates land immediately,
  // falling back to cache when offline.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (req.mode === "navigate") {
          return (await caches.match("./index.html")) || Response.error();
        }
        return Response.error();
      }),
  );
});
