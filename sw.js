// Keeps KOVA's own files on the phone, so the app opens without the internet.
// It answers from the phone at once and checks for a newer version in the background,
// so a change you publish shows up the next time KOVA opens.
// The AI model is kept by WebLLM in its own caches ("webllm/..."), and KOVA's eyes by Transformers.js
// ("transformers-cache"): this file never touches those. Big helpers (the PDF reader, and the eyes'
// engine from jsDelivr) are kept here the first time they are used.
const KEEP = "kova-mobile";
const FILES = [
  "./", "./index.html", "./style.css", "./app.js", "./account.js", "./config.js", "./worker.js", "./orb.js",
  "./internet.js", "./documents.js", "./phone.js", "./eyes.js", "./eyes-worker.js", "./lib/jszip.min.js",
  "./lib/web-llm.js", "./lib/supabase.js", "./manifest.webmanifest", "./privacy.html", "./terms.html",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png", "./icons/apple-touch-icon.png",
];
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const HELPERS = /^https:\/\/cdn\.jsdelivr\.net\/npm\/(@huggingface\/transformers|onnxruntime-web)@/; // the engine of KOVA's eyes

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(KEEP).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => /^kova-mobile-\d/.test(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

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
    event.respondWith(fromPhone(request, KEEP, request.mode === "navigate" ? "./index.html" : null));
  } else if (FONTS.test(request.url)) {
    event.respondWith(fromPhone(request, `${KEEP}-fonts`));
  } else if (HELPERS.test(request.url)) {
    event.respondWith(fromPhone(request, `${KEEP}-helpers`)); // versions are fixed, so the copy never gets old
  }
  // Everything else (the AI download, sign-in, payments) goes straight to the internet.
});
