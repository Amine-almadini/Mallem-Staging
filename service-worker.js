/*
 * Maallem service worker.
 *
 * Only the same-origin application shell is cached. Firebase, Google Fonts and
 * any other third-party request always go to the network, because caching
 * authentication or Firestore traffic would create stale/unsafe behaviour.
 */
const CACHE_VERSION = "mallem-shell-v13";
const APP_SHELL = [
  "./",
  "./index.html",
  "./main.html",
  "./manifest.json",
  "./theme.css",
  "./landing.css",
  "./style.css",
  "./firebase-config.js",
  "./landing.js",
  "./app.js",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/Admin.html")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || caches.match("./main.html") || caches.match("./index.html");
        })
    );
    return;
  }

  const isShellAsset = /\.(?:css|js|png|svg|webmanifest)$/.test(url.pathname);
  if (!isShellAsset) return;

  // Network-first keeps code and styles current after a deployment. The cached
  // copy is only a fallback when the network is unavailable.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || Response.error()))
  );
});
