const CACHE_VERSION = "kiosk-cache-v6";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const DATA_CACHE = `${CACHE_VERSION}-data`;
const MEDIA_CACHE = "kiosk-media-v1";

const STATIC_ASSETS = ["/", "/manifest.json", "/favicon.ico"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (
            key !== STATIC_CACHE &&
            key !== DATA_CACHE &&
            key !== MEDIA_CACHE
          ) {
            return caches.delete(key);
          }
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const pathname = url.pathname;

  // Never cache admin routes
  if (pathname.startsWith("/adm")) {
    event.respondWith(fetch(request));
    return;
  }

  // Never cache analytics or active write/ping routes directly with SW cache
  if (pathname.startsWith("/api/analytics")) {
    event.respondWith(fetch(request));
    return;
  }

  // Audio/video byte range requests -> let browser handle
  if (request.headers.has("range")) {
    event.respondWith(fetch(request));
    return;
  }

  // 1. Data endpoints: /api/kiosk-data, /api/weather
  // Stale-While-Revalidate: Return cached JSON immediately for 0ms lag, revalidate in background
  if (pathname.startsWith("/api/kiosk-data") || pathname.startsWith("/api/weather")) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.ok) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => null);

        return (
          cachedResponse ||
          (await fetchPromise) ||
          new Response(JSON.stringify({ error: "offline" }), {
            headers: { "Content-Type": "application/json" },
          })
        );
      })
    );
    return;
  }

  // 2. Main Page Navigation: Stale-While-Revalidate
  if (pathname === "/") {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.ok) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => null);

        return cachedResponse || (await fetchPromise) || caches.match("/");
      })
    );
    return;
  }

  // 3. Static assets & Uploaded Media (photos, videos, icons, fonts)
  // Cache-First: Instant load from local cache, fetch once if missing
  if (
    pathname.startsWith("/_next/static") ||
    pathname.startsWith("/uploads") ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".jpg") ||
    pathname.endsWith(".jpeg") ||
    pathname.endsWith(".webp") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".ico")
  ) {
    const targetCache = pathname.startsWith("/uploads") ? MEDIA_CACHE : STATIC_CACHE;
    event.respondWith(
      caches.open(targetCache).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;

        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch (err) {
          return cached || new Response("", { status: 404, statusText: "Offline Not Found" });
        }
      })
    );
    return;
  }

  // Default fallback for any other GET requests
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match("/"));
    })
  );
});
