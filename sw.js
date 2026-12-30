// Keeps KOVA's own files on the phone, so the app opens without the internet.
// KOVA's own files come from the internet first (fresh), and from the phone without the internet,
// so a change you publish shows up the next time KOVA opens.
// The AI model is kept by WebLLM in its own caches ("webllm/..."), and KOVA's eyes by Transformers.js
// ("transformers-cache"): this file never touches those. Big helpers (the PDF reader, and the eyes'
// engine from jsDelivr) are kept here the first time they are used.
const KEEP = "kova-mobile";
const FILES = [
  "./", "./index.html", "./style.css", "./app.js", "./account.js", "./config.js", "./worker.js", "./orb.js",
  "./internet.js", "./documents.js", "./files.js", "./phone.js", "./eyes.js", "./eyes-worker.js", "./lib/jszip.min.js",
  "./lib/web-llm.js", "./lib/supabase.js", "./manifest.webmanifest", "./privacy.html", "./terms.html",
  "./icons/icon-192-v2.png", "./icons/icon-512-v2.png", "./icons/maskable-512-v2.png", "./icons/apple-touch-icon-v2.png",
];
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const HELPERS = /^https:\/\/cdn\.jsdelivr\.net\/npm\/(@huggingface\/transformers|onnxruntime-web)@/; // the engine of KOVA's eyes

self.addEventListener("install", (event) => {
  // cache: "reload" skips the browser's own short-term copy, so a new version is really new
  event.waitUntil(caches.open(KEEP).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => /^kova-mobile-\d/.test(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

// KOVA's own files: from the internet first, so a change you publish shows the next time KOVA opens.
// Without the internet (or if it takes more than 4 seconds), the phone's copy answers.
async function fromInternet(request, fallback) {
  const cache = await caches.open(KEEP);
  const fresh = fetch(new Request(request.url, { cache: "no-cache", credentials: "same-origin" })).then((reply) => {
    if (reply.redirected && request.mode === "navigate") return Response.redirect(reply.url, 302); // a page can't be answered with a followed redirect
    if (reply.ok) cache.put(request, reply.clone());
    return reply.ok ? reply : null;
  }).catch(() => null);
  const slow = new Promise((done) => setTimeout(() => done(null), 4000));
  const reply = await Promise.race([fresh, slow]);
  if (reply) return reply;
  const kept = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
  return kept || (await fresh) || (fallback && (await cache.match(fallback))) || Response.error();
}

// From the phone first; meanwhile, a fresh copy for next time
async function fromPhone(request, cacheName, fallback) {
  const cache = await caches.open(cacheName);
  const kept = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
  const fresh = fetch(request).then((reply) => {
    if (reply.ok || reply.type === "opaque") cache.put(request, reply.clone());
    return reply;
  }).catch(() => null);
  return kept || (await fresh) || (fallback && (await cache.match(fallback))) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === location.origin) {
    // Coming back from signing in or paying has a ?code= or ?premium= in the address: always ask the internet
    if (request.mode === "navigate" && url.search) {
      event.respondWith(fetch(request).catch(() => caches.match("./index.html")));
      return;
    }
    event.respondWith(fromInternet(request, request.mode === "navigate" ? "./index.html" : null));
  } else if (FONTS.test(request.url)) {
    event.respondWith(fromPhone(request, `${KEEP}-fonts`));
  } else if (HELPERS.test(request.url)) {
    event.respondWith(fromPhone(request, `${KEEP}-helpers`)); // versions are fixed, so the copy never gets old
  }
  // Everything else (the AI download, sign-in, payments) goes straight to the internet.
});
