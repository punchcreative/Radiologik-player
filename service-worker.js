const activeCacheVersion = 1821; // ook aanpassen in app.json (bijv. 1.8.8)
const activeCacheName = `rlplayer-${activeCacheVersion}`;

console.log(`Service Worker: Using cache version ${activeCacheVersion}`);

// Service workers can't directly listen for FTP uploads or external file changes.
// The fetch event only triggers when a client requests the file.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) {
    console.log(
      "Service Worker: Ignoring external request:",
      event.request.url,
    );
    return;
  }

  // Handle album artwork specifically: Network-First strategy
  if (
    url.pathname === "/albumart/art-00.jpg" ||
    url.pathname.endsWith("/albumart/art-00.jpg") ||
    event.request.url.includes("art-00.jpg")
  ) {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse.ok) {
            const cache = await caches.open(activeCacheName);
            await cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch (error) {
          const cachedResponse = await caches.match(event.request);
          return cachedResponse || Response.error();
        }
      })(),
    );
    return;
  }

  // Special handling for local playlist.json - always fetch fresh
  if (
    url.pathname === "/playlist.json" ||
    url.pathname.endsWith("/playlist.json") ||
    event.request.url.includes("playlist.json")
  ) {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(event.request, {
            cache: "no-cache",
            headers: {
              "Cache-Control": "no-cache, no-store, must-revalidate",
            },
          });
          if (!networkResponse.ok) {
            throw new Error(
              `Network response not ok: ${networkResponse.status}`,
            );
          }
          return networkResponse;
        } catch (error) {
          console.error(
            "Service Worker: Failed to fetch playlist.json from network:",
            error,
          );
          return Response.error();
        }
      })(),
    );
    return;
  }

  // Cache-First strategy voor statische media (afbeeldingen & fonts)
  if (
    event.request.destination === "image" ||
    event.request.destination === "font" ||
    event.request.url.includes(".png") ||
    event.request.url.includes(".jpg") ||
    event.request.url.includes(".svg") ||
    event.request.url.includes(".woff2")
  ) {
    event.respondWith(
      caches.open(activeCacheName).then(async (cache) => {
        const cachedResponse = await cache.match(event.request);
        if (cachedResponse) {
          return cachedResponse;
        }

        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse.ok) {
            cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          return Response.error();
        }
      }),
    );
    return;
  }

  // Network-First strategy voor HTML, CSS, JS en app.json
  if (
    event.request.mode === "navigate" ||
    event.request.destination === "style" ||
    event.request.destination === "script" ||
    event.request.destination === "document" ||
    event.request.url.endsWith("app.json") ||
    event.request.url.includes(".css") ||
    event.request.url.includes(".js")
  ) {
    event.respondWith(
      caches.open(activeCacheName).then(async (cache) => {
        // Voor app.json altijd no-store gebruiken zodat versie altijd vers is
        if (event.request.url.endsWith("app.json")) {
          try {
            const networkResponse = await fetch(event.request, {
              cache: "no-store",
            });
            if (networkResponse.ok) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          } catch (error) {
            console.warn(
              "Service Worker: Network failed for app.json, serving from cache.",
            );
            return await cache.match(event.request);
          }
        }

        // Voor HTML, CSS en JS: eerst netwerk, bij offline terugvallen op cache
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse.ok) {
            cache.put(event.request, networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cachedResponse = await cache.match(event.request);
          return (
            cachedResponse ||
            (await cache.match("/offline.html")) ||
            Response.error()
          );
        }
      }),
    );
  }
});

self.addEventListener("error", (event) => {
  console.error("Service Worker error:", event);
});

// Service worker installation
self.addEventListener("install", (event) => {
  console.log("Service Worker: Installing...");

  event.waitUntil(
    caches.open(activeCacheName).then(async (cache) => {
      const criticalAssets = [
        "index.html",
        "offline.html",
        "css/style.css",
        "css/bootstrap.min.css",
        "js/script.js",
        "js/bootstrap.bundle.min.js",
        "js/env-loader.js",
        "img/app-icon.png",
        "img/cover.png",
        "manifest.json",
        "app.json",
      ];

      console.log("Service Worker: Caching critical assets...");

      try {
        await cache.addAll(criticalAssets);
        console.log("Service Worker: Critical assets cached successfully");
      } catch (error) {
        console.warn("Service Worker: Some assets failed to cache:", error);
      }
    }),
  );

  self.skipWaiting();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    console.log(
      "Service Worker: Received 'SKIP_WAITING' message, activating new worker.",
    );
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  console.log("Service Worker: Activating...");

  const cacheAllowList = [activeCacheName];

  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (!cacheAllowList.includes(key)) {
              console.log(`Service Worker: Removing old cache: ${key}`);
              return caches.delete(key);
            }
          }),
        );
      })
      .then(() => {
        console.log("Service Worker: Activation complete, taking control");
        return self.clients.claim();
      }),
  );
});
