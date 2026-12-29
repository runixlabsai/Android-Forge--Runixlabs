const CACHE_NAME = "runix-forge-shell-v5";
const API_CACHE_NAME = "runix-forge-api-v1";
const PRECACHE_URLS = [
  "/",
  "/manifest.webmanifest",
  "/brand-sigil.webp",
  "/apple-touch-icon.png",
  "/pwa-192x192.png",
  "/pwa-512x512.png",
  "/pwa-maskable-512x512.png",
];

// Strictly read-only, non-sensitive API snapshots safe for stale-while-revalidate offline viewing
const CACHEABLE_READ_PATHS = new Set(["/api/automation/nodes", "/api/ai/memory"]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== API_CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("sync", (event) => {
  if (event.tag === "runix-dlq-sync") {
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: "RUNIX_FLUSH_OFFLINE_QUEUE" });
        }
      })
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/webpack-hmr")) return;

  // Stale-while-revalidate for safe read-only fleet & memory snapshots
  if (CACHEABLE_READ_PATHS.has(url.pathname)) {
    event.respondWith(
      caches.open(API_CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkFetch = fetch(request)
            .then((response) => {
              if (response.ok) {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached || Response.error());
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(() => caches.match("/").then((cached) => cached || Response.error()))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || Response.error());
      return cached || networkFetch;
    })
  );
});

self.addEventListener("push", (event) => {
  let fallbackPayload = {
    title: "Runix Forge Alert",
    body: "Fleet alert received. Tap to inspect telemetry and active rules.",
    url: "/?tab=automation",
  };

  const show = async () => {
    try {
      if (event.data) {
        const parsed = event.data.json();
        fallbackPayload = {
          title: parsed.title || fallbackPayload.title,
          body: parsed.body || fallbackPayload.body,
          url: parsed.url || fallbackPayload.url,
        };
      } else {
        // Empty VAPID tickle wake-up: pull live alert summary from origin
        const res = await fetch("/api/automation/alerts", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          const alerts = Array.isArray(data.activeAlerts) ? data.activeAlerts : [];
          if (alerts.length > 0) {
            const first = alerts[0];
            fallbackPayload = {
              title: `Runix Alert (${alerts.length})`,
              body: first.message || `${first.nodeName || first.nodeId}: ${first.kind}`,
              url: "/?tab=automation",
            };
          }
        }
      }
    } catch {
      if (event.data) {
        try {
          fallbackPayload.body = event.data.text();
        } catch {
          /* ignore */
        }
      }
    }

    return self.registration.showNotification(fallbackPayload.title, {
      body: fallbackPayload.body,
      icon: "/pwa-192x192.png",
      badge: "/pwa-192x192.png",
      data: { url: fallbackPayload.url },
    });
  };

  event.waitUntil(show());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    event.notification.data && typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/?tab=automation";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
