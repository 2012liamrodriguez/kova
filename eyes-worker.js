// KOVA's eyes: a small Qwen 3.5 that can see (0.8B, the same family as KOVA's brain).
// It runs in the phone with WebGPU through Transformers.js. The first photo downloads it
// (about 850 MB, once). The photo never leaves the phone.
// Transformers.js comes from jsDelivr (sw.js keeps a copy on the phone after the first time).
import { env, AutoProcessor, Qwen3_5ForConditionalGeneration, RawImage } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js";

const MODEL = "onnx-community/Qwen3.5-0.8B-ONNX-OPT";
const SIDE = 448; // photos are made this small first: enough to see, and much faster
env.allowLocalModels = false;

let processor = null;
let model = null;

async function wake(f16) {
  const files = new Map();
  const progress = (report) => {
    if (report.status !== "progress" || !report.total) return;
    files.set(report.file, [report.loaded, report.total]);
    let loaded = 0, total = 0;
    for (const [have, all] of files.values()) { loaded += have; total += all; }
    postMessage({ type: "progress", loaded, total });
  };
  processor ||= await AutoProcessor.from_pretrained(MODEL);
  model ||= await Qwen3_5ForConditionalGeneration.from_pretrained(MODEL, {
    // without 16-bit math on the graphics chip, the eyes use the smaller 4-bit version everywhere
    dtype: { embed_tokens: "q4", vision_encoder: f16 ? "fp16" : "q4", decoder_model_merged: "q4" },
    device: "webgpu",
    progress_callback: progress,
  });
}

async function look(blob, question) {
  let image = await RawImage.fromBlob(blob);
  const scale = SIDE / Math.max(image.width, image.height);
  if (scale < 1) image = await image.resize(Math.round(image.width * scale), Math.round(image.height * scale));
  const prompt = `<|im_start|>user\n<|vision_start|><|image_pad|><|vision_end|>${question}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n`;
  const inputs = await processor(prompt, image);
  const output = await model.generate({ ...inputs, max_new_tokens: 360, do_sample: false, repetition_penalty: 1.1 });
  const fresh = output.slice(null, [inputs.input_ids.dims.at(-1), null]);
  return processor.batch_decode(fresh, { skip_special_tokens: true })[0].trim();
}

self.onmessage = async ({ data }) => {
  try {
    await wake(data.f16);
    postMessage({ type: "awake" });
    const text = await look(data.blob, data.question);
    postMessage({ type: "seen", id: data.id, text });
  } catch (error) {
    postMessage({ type: "error", id: data.id, error: String((error && error.message) || error) });
  }
};
