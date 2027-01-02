// Use the registration scope, not the host root: GitHub project pages can
// share their origin with unrelated sites and other copies of this viewer.
const scope = self.registration.scope;
const release = "build-7ea03996d7e4933a";
const prefix = "rail-assembly:" + scope + ":";
const cacheName = prefix + release;
const index = new URL("index.html", scope).href;
const standalone = new URL("Rail_Assembly_3D.html", scope).href;
const icons = ["manifest.webmanifest", "rail-192.png", "rail-512.png"];

async function readShellHead(response) {
  // A truncated HTTP 200 can end cleanly, without a stream error. Validate
  // the complete document before either installing or refreshing the cache.
  const html = await response.clone().text();
  if (!html.includes("</html>")) throw new Error("Incomplete rail viewer HTML");
  return html.split("</head>", 1)[0];
}

async function fetchShell() {
  // Revalidate the page the player has already downloaded first. A dropped
  // connection can fail while reading the body, long after the HTTP 200.
  for (const url of [scope, index, scope + "?install=" + release]) {
    try {
      const response = await fetch(url, { cache: "no-cache" });
      if (!response.ok) continue;
      return { response, head: await readShellHead(response) };
    } catch {
      // Try the next same-site entry. Never install a partial HTML shell.
    }
  }
  throw new Error("Could not cache the complete rail viewer");
}

async function installShell() {
  const { response, head } = await fetchShell();
  // The development entry has local scripts/styles. The Pages entry already
  // embeds them, so an unconditional list of assets would break installation.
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
    if (response.ok && (key === index || key === standalone))
      await readShellHead(response);
  } catch {
    // Offline and interrupted HTML transfers use the same last-good fallback.
    response = undefined;
  }
  if (response?.ok) {
    try {
      await cache.put(key, response.clone());
    } catch (error) {
      // Cache.put reads the entire stream. If the transfer broke, don't
      // replace the working page with the damaged response. A quota failure
      // alone should not hide a valid online update.
      if (error.name !== "QuotaExceededError") {
        const previous = await cache.match(key);
        if (previous) return previous;
      }
    }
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
