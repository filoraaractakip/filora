/* FILORA PWA service worker — network-first for HTML so GitHub/Cloudflare updates are not trapped by stale cache. */
const CACHE_NAME = "filora-shell-v1";
const APP_SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("filora-shell-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req, {cache: "no-store"});
        if (fresh && fresh.ok) { const c = await caches.open(CACHE_NAME); c.put("./index.html", fresh.clone()); }
        return fresh;
      } catch (_) {
        return (await caches.match(req)) || (await caches.match("./index.html")) || Response.error();
      }
    })());
    return;
  }
  if (/\.(?:html|js|css|webmanifest|png|svg|woff2?)$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) cache.put(req, fresh.clone());
        return fresh;
      } catch (_) { return (await cache.match(req)) || Response.error(); }
    })());
  }
});


// FILORA Web Push: this handler runs even when the page is not open.
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; }
    catch (_) { data = { body: event.data ? event.data.text() : "Yeni bildiriminiz var." }; }
    const title = data.title || "FILORA";
    const options = {
      body: data.body || "Yeni bir bildiriminiz var.",
      icon: "./icon-192.png",
      badge: "./icon-192.png",
      tag: data.tag || ("filora-" + Date.now()),
      renotify: true,
      data: { url: data.url || "./" },
      vibrate: [160, 80, 160]
    };
    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "./", self.location.href);
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && "navigate" in client) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});
