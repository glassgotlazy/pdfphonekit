/* PDF Toolkit service worker: makes the app open and work with no connection.
   Bump VERSION whenever you change any file in this folder, so phones pick up the update. */
const VERSION = "v3";
const CACHE = `pdf-toolkit-${VERSION}`;

// The app itself (same folder as this file). All must be cached, or the install fails
// and the old version stays.
const APP = ["./", "./index.html", "./manifest.webmanifest",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png", "./icons/apple-touch-icon.png",
  "./fonts/geist-latin.woff2", "./fonts/geist-mono-latin.woff2",
  "./vendor/pdf-lib-1.17.1/pdf-lib.min.js",
  "./vendor/jszip-3.10.1/jszip.min.js",
  "./vendor/pdfjs-3.11.174/pdf.min.js",
  "./vendor/pdfjs-3.11.174/pdf.worker.min.js"];

// qpdf (only used by Lock / Unlock / Repair) is large: cache it best effort, and on first use.
const EXTRA = ["./vendor/qpdf-wasm-0.0.2/qpdf.mjs", "./vendor/qpdf-wasm-0.0.2/qpdf.js",
  "./vendor/qpdf-wasm-0.0.2/browser.js", "./vendor/qpdf-wasm-0.0.2/qpdf.wasm"];

async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(APP);
  await Promise.allSettled(EXTRA.map(u => cache.add(u)));
}

self.addEventListener("install", e => { e.waitUntil(precache().then(() => self.skipWaiting())); });

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith("pdf-toolkit-") && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

// Cached copy now, fresh copy in the background for next time.
async function staleWhileRevalidate(req, cacheKey) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(cacheKey || req, { ignoreSearch: true });
  const fresh = fetch(req).then(res => {
    if (res && res.ok) cache.put(cacheKey || req, res.clone());
    return res;
  }).catch(() => null);
  return cached || (await fresh) || Response.error();
}

// Versioned files (vendor/, fonts/) never change at the same URL.
async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req, { ignoreSearch: true });
  if (cached) return cached;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {            // opening the app, any #tool link
    e.respondWith(staleWhileRevalidate(req, "./index.html"));
  } else if (/\/(vendor|fonts)\//.test(url.pathname)) {
    e.respondWith(cacheFirst(req));
  } else {
    e.respondWith(staleWhileRevalidate(req));
  }
});
