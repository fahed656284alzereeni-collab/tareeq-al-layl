const STATIC_CACHE = "mersal-static-v61";
const GAME_AUDIO_URLS = new Set([
  "https://sfxmint.com/dl/mechanical-engine-87.mp3",
  "https://sfxmint.com/dl/car-engine-start-03.mp3",
  "https://sfxmint.com/dl/mechanical-engine-91.mp3",
  "https://sfxmint.com/dl/electric-car-acceleration-01.mp3",
  "https://sfxmint.com/dl/car-slowing-to-a-stop-01.mp3",
  "https://sfxmint.com/dl/mechanical-tire-screech-02.mp3"
]);
const STATIC_PATHS = new Set([
  "/app.js",
  "/broadcast-chat.js",
  "/auth-bootstrap.js",
  "/supabase-client.js",
  "/tools.js",
  "/driving-game.js",
  "/channels.js",
  "/communities.js",
  "/posts.js",
  "/styles.css",
  "/inclusive-responsive.css",
  "/mersal-redesign.css",
  "/mersal-experience-v2.css",
  "/icon.svg",
  "/manifest.webmanifest"
]);

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith("mersal-static-") && key !== STATIC_CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Cache only the app shell and versioned same-origin assets. Supabase requests,
// OAuth callbacks, uploads, realtime traffic, and all other API calls stay network-only.
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (GAME_AUDIO_URLS.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      try {
        // Fetch the complete audio file so Range-based media requests can be
        // replayed offline from a normal cached response.
        const response = await fetch(new Request(url.href, { mode: "cors", credentials: "omit" }));
        if (response.ok) await cache.put(url.href, response.clone());
        return response;
      } catch (error) {
        const cached = await cache.match(url.href);
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (url.pathname !== "/" || url.search) return;
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      try {
        // Prefer the latest deployed app shell; use the cached copy only offline.
        const response = await fetch(request, { cache: "no-store" });
        if (response.ok) await cache.put("/", response.clone());
        return response;
      } catch (error) {
        const cached = await cache.match("/");
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  if (!STATIC_PATHS.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(STATIC_CACHE);
    try {
      // Refresh same-origin app assets instead of serving stale cache-first copies.
      const response = await fetch(request, { cache: "no-store" });
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(request);
      if (cached) return cached;
      throw error;
    }
  })());
});

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data ? event.data.text() : "" }; }
  const title = payload.title || "مرسال";
  const options = {
    body: payload.body || "وصلتك رسالة جديدة",
    icon: "/icon.svg",
    badge: "/icon.svg",
    tag: payload.tag || "mersal-message",
    renotify: true,
    data: { url: payload.url || "/" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && "focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    if (clients.openWindow) await clients.openWindow(target);
  })());
});