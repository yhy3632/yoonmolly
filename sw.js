const CACHE = "yoonmolly-shell-v18";

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

function isApi(url) {
  return url.pathname.includes("/api/");
}

function isAdmin(url) {
  return url.pathname.includes("/rainbow-bridge/admin");
}

function isAudio(url) {
  return url.pathname.endsWith(".mp3");
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll([
        scopeUrl("./"),
        scopeUrl("css/styles.css"),
        scopeUrl("js/site.js"),
        scopeUrl("js/install.js"),
        scopeUrl("js/i18n.js"),
        scopeUrl("js/paths.js"),
        scopeUrl("js/analytics.js"),
        scopeUrl("js/data.js"),
        scopeUrl("assets/fonts/Pretendard-subset.woff2"),
        scopeUrl("assets/fonts/NotoSansJP-subset.woff2"),
        scopeUrl("assets/icons/molly-hero-face-192.png"),
        scopeUrl("assets/icons/molly-hero-face-512.webp"),
        scopeUrl("apple-touch-icon.png"),
        scopeUrl("manifest.webmanifest"),
      ]),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isApi(url) || isAdmin(url) || isAudio(url)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match(scopeUrl("./")))),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetched = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetched;
    }),
  );
});
