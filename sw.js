// Use the registration scope, not the host root: GitHub project pages can
// share their origin with unrelated sites and other copies of this viewer.
const scope = self.registration.scope;
const release = "build-1fdfd5106a151cee";
const prefix = "rail-assembly:" + scope + ":";
const cacheName = prefix + release;
const index = new URL("index.html", scope).href;
const standalone = new URL("Rail_Assembly_3D.html", scope).href;
const icons = ["manifest.webmanifest", "rail-192.png", "rail-512.png"];
const geometryPath = /^assets\/models\/geometry-[0-9a-f]{16}\.bin$/;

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

function shellAssets(head) {
  // Both modular scripts and Pages binary preloads are declared in the head.
  const files = new Set(icons);
  const parts = new Map();
  for (const [tag, path] of head.matchAll(
    /<(?:script|link)\b[^>]*\b(?:src|href)=["']\.\/(assets\/[^"']+)["'][^>]*>/gi,
  )) {
    if (!geometryPath.test(path)) files.add(path);
    else {
      const bytes = Number(tag.match(/\bdata-rail-part=["'](\d+)["']/i)?.[1]);
      if (!Number.isSafeInteger(bytes) || bytes <= 0)
        throw new Error("Invalid geometry length: " + path);
      parts.set(new URL(path, scope).href, bytes);
    }
  }
  return { files, parts };
}

async function cachePart(cache, url, bytes) {
  if (await cache.match(url)) return;
  // Reuse the browser's preload, but bypass it if the transfer was incomplete.
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = await fetch(url, { cache: attempt ? "reload" : "force-cache" });
      if (
        response.status !== 200 ||
        (await response.clone().arrayBuffer()).byteLength !== bytes
      )
        throw new Error("Incomplete geometry: " + url);
    } catch (error) {
      if (attempt === 2) throw error;
      continue;
    }
    await cache.put(url, response);
    return;
  }
}

async function cacheParts(cache, parts) {
  // The viewer already preloads in parallel. Do not compete with it for a
  // second full set of connections during service worker installation.
  for (const [url, size] of parts) await cachePart(cache, url, size);
}

async function installShell() {
  const { response, head } = await fetchShell();
  const { files, parts } = shellAssets(head);
  const cache = await caches.open(cacheName);
  await cache.addAll(
    [...files].map(
      (path) => new Request(new URL(path, scope), { cache: "reload" }),
    ),
  );
  await cacheParts(cache, parts);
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
  let head;
  try {
    response = await fetch(request, { cache: "no-cache" });
    if (response.ok && (key === index || key === standalone))
      head = await readShellHead(response);
  } catch {
    // Offline and interrupted HTML transfers use the same last-good fallback.
    response = undefined;
  }
  if (response?.ok) {
    try {
      // A new HTML release may arrive before its worker. Never replace the
      // working offline page until all the files it references are available.
      if (head) await cacheParts(cache, shellAssets(head).parts);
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

async function geometryFirst(request, key) {
  const cache = await caches.open(cacheName);
  // Only cachePart may write these keys: an unknown preload from a newer
  // page has no trusted length until its HTML arrives.
  return (await cache.match(key)) || fetch(request);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  url.search = url.hash = "";
  if (!url.href.startsWith(scope)) return;
  const path = url.href.slice(scope.length);
  const key = !path ? index : url.href;
  if (geometryPath.test(path)) {
    event.respondWith(geometryFirst(request, key));
    return;
  }
  if (
    key === index ||
    key === standalone ||
    path.startsWith("assets/") ||
    icons.includes(path)
  )
    event.respondWith(networkFirst(request, key));
});
