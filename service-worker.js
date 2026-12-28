/* Hazari Score — service worker (auto-update)
 * প্রতি আপডেটে CACHE_VERSION এক বাড়াতে হবে (v12 → v13 …)।
 * index.html, সব .js, .css, casino-config.js — network-first (আগে নতুন, না পেলে ক্যাশ)।
 * ছবি — cache-first (দ্রুত + অফলাইন)।
 * নতুন সংস্করণ এলে skipWaiting + clients.claim → পেজ নিজে একবার reload হয়। */
const CACHE_VERSION = "v12";
const CACHE_NAME = "hazari-score-" + CACHE_VERSION;

const PRECACHE = [
  "./",
  "index.html",
  "manifest.json",
  "games-data.js",
  "games-adda.js",
  "games-casino-1.js",
  "games-casino-2.js",
  "games-intl.js",
  "casino.css",
  "casino-config.js",
  "casino-net.js",
  "casino-games.js",
  "hosts.js",
  "casino-audio.js",
  "casino-ui.js",
  "scores.js",
  "extras.js",
  "splash.jpg",
  "winner.jpg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png"
];

// network-first: পেজ (HTML), সব JS, CSS, JSON (casino-config.js সহ)
const NETWORK_FIRST = /\.(?:html?|js|css|json|webmanifest)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // leave third-party requests alone

  const isNav = req.mode === "navigate";
  const networkFirst = isNav || NETWORK_FIRST.test(url.pathname) || /\/$/.test(url.pathname);

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    if (networkFirst) {
      // আগে ইন্টারনেট থেকে নতুনটা; না পেলে ক্যাশেরটা
      try {
        const fresh = await fetch(req, { cache: "no-store" });
        if (fresh && fresh.ok && fresh.type === "basic") {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (e) {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        if (isNav) {
          const shell = await cache.match("index.html");
          if (shell) return shell;
        }
        return new Response("Offline", { status: 503, statusText: "Offline" });
      }
    }

    // ছবি ও বাকি স্ট্যাটিক: cache-first
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok && fresh.type === "basic") {
        cache.put(req, fresh.clone()).catch(() => {});
      }
      return fresh;
    } catch (e) {
      return new Response("Offline", { status: 503, statusText: "Offline" });
    }
  })());
});
