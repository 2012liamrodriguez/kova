// Looks at photos with KOVA's eyes (eyes-worker.js), and puts them to sleep when they rest,
// so the phone has its memory back for KOVA's brain.
const RESTING = 3 * 60e3;
const CACHE = "transformers-cache"; // where Transformers.js keeps the downloaded eyes

let worker = null;
let restTimer = null;
let asked = 0;
const waiting = new Map();

export const SIZE_MB = 850;

function sleep() {
  if (worker) worker.terminate();
  worker = null;
  for (const [, job] of waiting) job.fail(new Error("KOVA's eyes stopped"));
  waiting.clear();
}

// What the eyes see in the photo, answering the question. progress(loaded, total) while downloading.
export function look(blob, question, { f16 = true, progress = () => {}, awake = () => {} } = {}) {
  if (window.KOVA_TEST_EYES) return window.KOVA_TEST_EYES.look(blob, question, progress);
  clearTimeout(restTimer);
  worker ||= new Worker(new URL("./eyes-worker.js", import.meta.url), { type: "module" });
  const id = ++asked;
  return new Promise((done, fail) => {
    waiting.set(id, { done, fail });
    worker.onmessage = ({ data }) => {
      if (data.type === "progress") return progress(data.loaded, data.total);
      if (data.type === "awake") return awake();
      const job = waiting.get(data.id);
      if (!job) return;
      waiting.delete(data.id);
      if (data.type === "seen") job.done(data.text);
      else job.fail(new Error(data.error));
      restTimer = setTimeout(sleep, RESTING);
    };
    worker.onerror = (event) => { sleep(); fail(new Error(event.message || "KOVA's eyes couldn't start")); };
    worker.postMessage({ id, blob, question, f16 });
  });
}

export async function downloaded() {
  if (window.KOVA_TEST_EYES) return !!window.KOVA_TEST_EYES.downloaded;
  try {
    const cache = await caches.open(CACHE);
    return (await cache.keys()).some((request) => /Qwen3\.5-0\.8B-ONNX/.test(request.url) && /onnx_data/.test(request.url));
  } catch (error) {
    return false;
  }
}

export async function forget() {
  sleep();
  try { await caches.delete(CACHE); } catch (error) { /* nothing to delete */ }
}

// What the eyes should say, so KOVA's brain can answer about the photo
export function question(words) {
  const asked = (words || "").trim();
  return "Describe this image in detail, for someone who can't see it: what and who is in it (don't guess names), " +
    "what they are doing, the place, colors, and any text exactly as written." +
    (asked ? ` Then answer this about the image: ${asked}` : "");
}
