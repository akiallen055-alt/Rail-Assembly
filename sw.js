// Use the registration scope, not the host root: GitHub project pages can
// share their origin with unrelated sites and other copies of this viewer.
const scope = self.registration.scope;
const release = "build-efc7765f7e01d962";
const prefix = "rail-assembly:" + scope + ":";
const cacheName = prefix + release;
const index = new URL("index.html", scope).href;
const standalone = new URL("Rail_Assembly_3D.html", scope).href;
const icons = ["manifest.webmanifest", "rail-192.png", "rail-512.png"];

async function installShell() {
  const response = await fetch(index, { cache: "reload" });
  if (!response.ok) throw new Error("Could not cache the rail viewer");
  // The development entry has local scripts/styles. The Pages entry already
  // embeds them, so an unconditional list of assets would break installation.
  const head = (await response.clone().text()).split("</head>", 1)[0];
  const files = new Set(icons);
  for (const [, path] of head.matchAll(
    /<(?:script|link)\b[^>]*\b(?:src|href)=["']\.\/(assets\/[^"']+)["']/gi,
  ))
    files.add(path);
  const cache = await caches.open(cacheName);
  await cache.addAll(
    [...files].map(
      (path) => new Request(new URL(path, scope), { cache: "reload" }),
    ),
  );
  await cache.put(index, response);
  await self.skipWaiting();
}
self.addEventListener("install", (event) => event.waitUntil(installShell()));

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

async function networkFirst(request, key) {
  const cache = await caches.open(cacheName);
  let response;
  try {
    response = await fetch(request, { cache: "no-cache" });
  } catch {
    // Offline and transient server failures both fall back to the last good copy.
  }
  if (response?.ok) {
    // A storage quota failure must not turn a successful online fetch into an error.
    await cache.put(key, response.clone()).catch(() => {});
    return response;
  }
  if (response && response.status < 500) return response;
  return (
    (await cache.match(key)) ||
    (key === standalone && (await cache.match(index))) ||
    response ||
    Response.error()
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  url.search = url.hash = "";
  if (!url.href.startsWith(scope)) return;
  const path = url.href.slice(scope.length);
  const key = !path ? index : url.href;
  if (
    key === index ||
    key === standalone ||
    path.startsWith("assets/") ||
    icons.includes(path)
  )
    event.respondWith(networkFirst(request, key));
});
