const CACHE_VERSION = "kiosk-cache-v15";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const DATA_CACHE = `${CACHE_VERSION}-data`;
const MEDIA_CACHE = "kiosk-media-v1";

const STATIC_ASSETS = ["/", "/manifest.json", "/favicon.ico"];

function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    fetch(request)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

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

  // Never cache analytics, health, or live music checks
  if (
    pathname.startsWith("/api/analytics") ||
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/api/music")
  ) {
    event.respondWith(fetch(request));
    return;
  }

  // Audio/video byte range requests -> let browser handle
  if (request.headers.has("range")) {
    event.respondWith(fetch(request));
    return;
  }

  // 1. Data endpoints: /api/kiosk-data, /api/weather
  // Network-First with 2.5s timeout -> always fresh when online, instant cache fallback when offline/slow
  if (pathname.startsWith("/api/kiosk-data") || pathname.startsWith("/api/weather")) {
    event.respondWith(
      caches.open(DATA_CACHE).then(async (cache) => {
        const cacheKey = new Request(url.origin + pathname);
        try {
          const networkResponse = await fetchWithTimeout(request, 2500);
          if (networkResponse && networkResponse.ok) {
            cache.put(cacheKey, networkResponse.clone());
            return networkResponse;
          }
        } catch {
          // Fall through to cached response
        }

        const cachedResponse = await cache.match(cacheKey);
        if (cachedResponse) {
          return cachedResponse;
        }

        return new Response(JSON.stringify({ error: "offline_no_cache" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      })
    );
    return;
  }

  // 2. Main Page Navigation: Stale-While-Revalidate (0ms boot + background refresh)
  if (pathname === "/" || request.mode === "navigate") {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cachedResponse = await cache.match("/");
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.ok) {
              cache.put("/", networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => null);

        if (cachedResponse) {
          return cachedResponse;
        }

        const netResp = await fetchPromise;
        if (netResp && netResp.ok) {
          return netResp;
        }

        return cachedResponse || new Response("Kiosk Offline", { status: 503 });
      })
    );
    return;
  }

  // 3. Static assets & Uploaded Media (photos, icons, fonts)
  if (
    pathname.startsWith("/_next/static") ||
    pathname.startsWith("/uploads") ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".jpg") ||
    pathname.endsWith(".jpeg") ||
    pathname.endsWith(".webp") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".ico") ||
    pathname.endsWith(".woff") ||
    pathname.endsWith(".woff2")
  ) {
    const targetCache = pathname.startsWith("/uploads") ? MEDIA_CACHE : STATIC_CACHE;
    event.respondWith(
      caches.open(targetCache).then(async (cache) => {
        const cacheKey = new Request(url.origin + pathname);
        const cached = (await cache.match(request)) || (await cache.match(cacheKey));
        if (cached) return cached;

        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.ok) {
            cache.put(cacheKey, networkResponse.clone());
          }
          return networkResponse;
        } catch {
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
