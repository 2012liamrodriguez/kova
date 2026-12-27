// KOVA on your phone.
// KOVA's brain (Qwen 3.5, the same family as on the PC) runs inside the phone with WebGPU,
// through WebLLM. After the first download it works without the PC and without the internet.
// Chats, memory and settings stay on the phone. Accounts and Premium are in account.js.
import * as account from "./account.js";

// ---------------------------------------------------------------- what you can change

const BRAINS = {
  fast: { name: "Fast", model: "Qwen3.5-0.8B", memory: 1.6, about: "For phones with little memory. Quick, but makes more mistakes." },
  normal: { name: "Normal", model: "Qwen3.5-2B", memory: 2.2, about: "The best for most phones." },
  smart: { name: "Smart", model: "Qwen3.5-4B", memory: 3.9, about: "Smarter and slower. For strong phones with 8 GB of RAM or more." },
};
const SETTINGS = {
  brain: "", downloaded: "", accepted: "", acceptedSent: "", length: "Normal", language: "Same as mine", deep: false, memory: true,
  speak: "When I talk", voice: "Español", name: "", about: "", color: "Cosmic", size: "Normal", dark: false, animations: true,
};
const LENGTHS = { Short: "Answer in 1 to 3 sentences, unless the user asks for more.", Normal: "", Detailed: "Give complete, detailed answers, with examples when they help." };
const LANGUAGES = { "Same as mine": "", English: "Always answer in English.", "Español": "Always answer in Spanish." };
const VOICES = { "Español": "es-MX", English: "en-US" };
const COLORS = ["Cosmic", "Ice", "Emerald", "Sunset", "Ruby"];
const STARTERS = {
  "Explain something": "Explain something to me. Ask me what I want to understand.",
  "Plan my day": "Help me plan my day. Ask me what I need to do.",
  "Brainstorm ideas": "Help me brainstorm ideas. Ask me what the topic is.",
  "Help me write": "Help me write something. Ask me what it is and who it's for.",
};
const TERMS = "2026-12-27"; // the version of terms.html. A new date asks everybody to accept again.
const HISTORY = 7000; // letters of the chat KOVA reads with each message (its memory holds about 4000 words)
const FILE_ROOM = 5000; // letters of a text file you send
const MOST_FACTS = 40;

const SYSTEM = `Your name is KOVA.
You are an advanced personal AI assistant.
You are intelligent, analytical, helpful and honest.
Explain complicated subjects step by step.
Communicate naturally.
Never pretend to know something you don't.
If a question is unclear, ask one short question before answering.
For math and code, check your work before you answer.
Start with the answer. Keep simple answers short, and give detail when the topic needs it.
Reply in the language the user writes in.
You run inside the user's phone, without the internet: you can't look things up, see pictures or do things on the phone. If you are not sure of a fact, say so.`;

const REMEMBER = `(This is not from the user. Read the user's last message again. Did they say something about themselves that will still be true and useful in other chats? For example their name, age group, where they live, their school or job, family, pets, likes, goals, projects, or how they like your answers. Or did they ask you to remember or to forget something?
What you remember now:
{facts}
Reply with one line for each change:
+ a short new fact, in the user's language
- the number of a fact that isn't true anymore, or that the user wants you to forget
If nothing changes, reply NONE. Never keep passwords, card numbers or other secrets.)`;
const REMEMBER_WORDS = /recuerda|remember|olvida|forget|me llamo|my name|soy de|i'?m from|tengo \d+ a[nñ]os|i'?m \d+/i;

// ---------------------------------------------------------------- small helpers

const $ = (id) => document.getElementById(id);
const escape = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const ICONS = {
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  listen: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2.5"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
};

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

let toastTimer;
function toast(text, seconds = 3.5) {
  const box = $("toast");
  box.textContent = text;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.hidden = true), seconds * 1000);
}

// A small, safe Markdown reader: bold, italics, code, lists, titles and links
function inline(text) {
  return text
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function blocks(text) {
  let html = "", list = null, lines = [];
  const flush = () => { if (lines.length) html += `<p>${inline(lines.join("<br>"))}</p>`; lines = []; };
  const close = () => { if (list) html += `</${list}>`; list = null; };
  for (const line of escape(text).split("\n")) {
    let found;
    if (!line.trim()) { flush(); close(); }
    else if ((found = line.match(/^#{1,4}\s+(.*)/))) { flush(); close(); html += `<h3>${inline(found[1])}</h3>`; }
    else if ((found = line.match(/^\s*[-*•]\s+(.*)/))) { flush(); if (list !== "ul") { close(); html += "<ul>"; list = "ul"; } html += `<li>${inline(found[1])}</li>`; }
    else if ((found = line.match(/^\s*\d+[.)]\s+(.*)/))) { flush(); if (list !== "ol") { close(); html += "<ol>"; list = "ol"; } html += `<li>${inline(found[1])}</li>`; }
    else { close(); lines.push(line); }
  }
  flush();
  close();
  return html;
}
function markdown(text) {
  return text.split("```").map((part, at) => at % 2
    ? `<pre><code>${escape(part.replace(/^[\w+#.-]*\n/, "").replace(/\n$/, ""))}</code></pre>`
    : blocks(part)).join("");
}

// What KOVA writes, without its hidden thinking
function visible(raw) {
  let text = raw.replace(/<think>[\s\S]*?<\/think>/g, "");
  const thinking = text.indexOf("<think>");
  if (thinking >= 0) text = text.slice(0, thinking);
  return text.replace(/^\s+/, "");
}

// ---------------------------------------------------------------- what stays on the phone

let settings = { ...SETTINGS };
try { settings = { ...SETTINGS, ...JSON.parse(localStorage.getItem("kova-settings") || "{}") }; } catch (error) { /* first time */ }
function saveSettings() {
  try { localStorage.setItem("kova-settings", JSON.stringify(settings)); } catch (error) { /* private mode */ }
  look();
}

let db = null;
const ask = (request) => new Promise((done, fail) => { request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error); });
async function openStore() {
  const request = indexedDB.open("kova", 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore("chats", { keyPath: "id" });
    request.result.createObjectStore("facts", { keyPath: "id", autoIncrement: true });
  };
  db = await ask(request);
}
const store = (name, mode = "readonly") => db.transaction(name, mode).objectStore(name);
const allOf = async (name) => (db ? ask(store(name).getAll()) : []);
const keep = async (name, item) => (db ? ask(store(name, "readwrite").put(item)) : null);
const drop = async (name, key) => (db ? ask(store(name, "readwrite").delete(key)) : null);

let chats = [];
let facts = [];
let chat = null; // the chat on screen

// ---------------------------------------------------------------- KOVA's brain

let engine = null;
let ready = false;
let waking = null; // while KOVA wakes up, a message waits for it
let busy = false;
let learning = Promise.resolve();
let gpu = { ok: false, f16: true };

async function checkGpu() {
  if (window.KOVA_TEST_GPU) return window.KOVA_TEST_GPU;
  if (!navigator.gpu) return { ok: false, reason: "WebGPU is missing in this browser." };
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { ok: false, reason: "The browser found no graphics chip it can use." };
    return { ok: true, f16: adapter.features.has("shader-f16") };
  } catch (error) {
    return { ok: false, reason: String(error) };
  }
}

const modelId = (brain) => `${BRAINS[brain].model}-${gpu.f16 ? "q4f16_1" : "q4f32_1"}-MLC`; // f32 for phones without 16-bit math

function recommended() {
  const ram = navigator.deviceMemory; // Android only; iPhones don't say
  if (ram && ram <= 4) return "fast";
  return "normal";
}

let library = null;
async function webllm() {
  library ||= await import("./lib/web-llm.js");
  return library;
}

let wakeLock = null;
async function keepScreenOn(on) {
  try {
    if (on && "wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    else if (wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (error) { /* not allowed: fine */ }
}

// Loads the brain into the phone's graphics chip, downloading it the first time
async function load(brain, progress) {
  const id = modelId(brain);
  if (window.KOVA_TEST_ENGINE) {
    engine = window.KOVA_TEST_ENGINE;
    await engine.reload(id, progress);
    return;
  }
  const web = await webllm();
  if (engine) {
    engine.setInitProgressCallback(progress);
    await engine.reload(id);
    return;
  }
  const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  engine = await web.CreateWebWorkerMLCEngine(worker, id, { initProgressCallback: progress });
}

function progressText(report) {
  const percent = Math.round((report.progress || 0) * 100);
  const fetched = (report.text || "").match(/(\d+)\s*MB fetched/i);
  if (/fetch/i.test(report.text || "") && fetched) return { percent, text: `Downloading KOVA's brain: ${fetched[1]} MB (${percent}%)` };
  if (/cache/i.test(report.text || "")) return { percent, text: `Waking up KOVA (${percent}%)` };
  return { percent, text: percent >= 100 ? "Almost ready..." : `Getting ready (${percent}%)` };
}

function trouble(error) {
  const text = String(error && error.message || error);
  if (/memory|OOM|allocate|device (was )?lost|too large/i.test(text)) return "This phone ran out of memory for this brain. Choose a smaller one (Fast).";
  if (/network|fetch|Failed to fetch|load failed/i.test(text)) return "The download stopped. Check the internet and try again: it continues where it stopped.";
  if (/quota|storage/i.test(text)) return "The phone is out of space. Free some space and try again.";
  return `KOVA couldn't start: ${text.slice(0, 160)}`;
}

// ---------------------------------------------------------------- accepting the terms

const agreed = () => settings.accepted === TERMS;

function showAgreement() {
  for (const box of document.querySelectorAll(".agree-box")) box.checked = agreed();
  document.body.classList.toggle("waiting-terms", !agreed());
}

document.addEventListener("change", (event) => {
  if (!event.target.classList.contains("agree-box")) return;
  settings.accepted = event.target.checked ? TERMS : "";
  saveSettings();
  showAgreement();
});

// True (and a little shake) when the terms still need to be accepted
function needsAgreement(screen) {
  if (agreed()) return false;
  const box = $(screen).querySelector(".agree");
  if (box) {
    box.classList.remove("missing");
    void box.offsetWidth; // so the shake plays again
    box.classList.add("missing");
    box.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  toast("First, accept the Terms and the Privacy Policy.");
  return true;
}

// ---------------------------------------------------------------- the screens

function show(screen) {
  for (const name of ["signin", "setup", "cannot", "app"]) $(name).hidden = name !== screen;
  document.body.classList.toggle("kv-setup", screen !== "app");
}

function look() {
  const body = document.body;
  for (const name of [...body.classList]) if (/^kv-(color|size)-|^kv-(dark|still)$/.test(name)) body.classList.remove(name);
  body.classList.add(`kv-color-${settings.color.toLowerCase()}`, `kv-size-${settings.size.toLowerCase()}`);
  if (settings.dark) body.classList.add("kv-dark");
  if (!settings.animations) body.classList.add("kv-still");
}

function setState(state) {
  document.body.classList.remove("kv-thinking", "kv-writing");
  if (state) document.body.classList.add(`kv-${state}`);
}

let chosen = "";
function showSetup(note = "") {
  show("setup");
  document.body.classList.remove("kv-chat");
  chosen ||= settings.brain || recommended();
  if (chosen === "smart" && !account.isPremium()) chosen = recommended();
  $("sizes").innerHTML = Object.entries(BRAINS).map(([key, brain]) => `
    <button class="size" type="button" role="radio" aria-checked="${key === chosen}" data-brain="${key}">
      <b>${brain.name}</b>${needsPremium(key) ? '<em class="badge">Premium</em>' : key === recommended() ? "<em>Recommended</em>" : ""}
      <span>${brain.about} Needs about ${brain.memory} GB of memory.</span>
    </button>`).join("");
  $("setup-lead").textContent = note || "KOVA's brain lives inside your phone. Download it once, and KOVA works anywhere, even without the internet.";
  $("download").disabled = false;
  $("download").textContent = settings.downloaded ? "Download this brain" : "Download KOVA";
  $("progress").hidden = true;
  $("back").hidden = !(settings.downloaded && engine);
  $("setup-agree").hidden = agreed();
  showAgreement();
}

$("back").addEventListener("click", () => {
  chosen = settings.brain;
  ready = true;
  openApp();
});

$("sizes").addEventListener("click", (event) => {
  const card = event.target.closest(".size");
  if (!card) return;
  if (needsPremium(card.dataset.brain)) return openPremium("smart");
  chosen = card.dataset.brain;
  for (const each of $("sizes").children) each.setAttribute("aria-checked", each === card);
});

$("download").addEventListener("click", async () => {
  if (needsAgreement("setup")) return;
  const button = $("download");
  button.disabled = true;
  button.textContent = "Downloading...";
  $("back").hidden = true;
  $("progress").hidden = false;
  keepScreenOn(true);
  try {
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); // the phone won't erase it to make room
  } catch (error) { /* fine */ }
  const old = settings.downloaded;
  try {
    await load(chosen, (report) => {
      const { percent, text } = progressText(report);
      $("progress").querySelector("i").style.width = `${percent}%`;
      $("progress").querySelector("p").textContent = text;
    });
    settings.brain = chosen;
    settings.downloaded = modelId(chosen);
    saveSettings();
    ready = true;
    if (old && old !== settings.downloaded && !window.KOVA_TEST_ENGINE) {
      try { (await webllm()).deleteModelAllInfoInCache(old); } catch (error) { /* it stays, no harm */ }
    }
    openApp();
    toast("KOVA is ready. It works without the internet now.");
  } catch (error) {
    showSetup(trouble(error));
  } finally {
    keepScreenOn(false);
  }
});

function openApp() {
  show("app");
  greet();
  renderChats();
  renderChat();
}

// ---------------------------------------------------------------- the chat

function greet() {
  const hour = new Date().getHours();
  const hello = hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 19 ? "Good afternoon" : "Good evening";
  $("greeting").textContent = `${hello}${settings.name ? ", " + settings.name : ""}. What do you need?`;
  $("starters").innerHTML = Object.keys(STARTERS).map((label) => `<button type="button" data-starter="${escape(label)}">${escape(label)}</button>`).join("");
}

$("starters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-starter]");
  if (button) send(STARTERS[button.dataset.starter]);
});

function bubble(message, live = false) {
  const item = document.createElement("div");
  if (message.role === "user") {
    item.className = "me";
    item.innerHTML = (message.file ? `<span class="file">📄 ${escape(message.file.name)}</span>` : "") + escape(message.content);
    return item;
  }
  item.className = live ? "kova live" : "kova";
  item.innerHTML = `<div class="words">${markdown(message.content)}</div>`;
  if (!live) addTools(item, message);
  return item;
}

function addTools(item, message) {
  const tools = document.createElement("div");
  tools.className = "tools";
  tools.innerHTML = `<button type="button" data-do="copy">${ICONS.copy}<span>Copy</span></button><button type="button" data-do="listen">${ICONS.listen}<span>Listen</span></button>`;
  tools.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.do === "copy") {
      try {
        await navigator.clipboard.writeText(message.content);
        button.querySelector("span").textContent = "Copied";
      } catch (error) {
        button.querySelector("span").textContent = "Can't copy";
      }
      setTimeout(() => (button.querySelector("span").textContent = "Copy"), 1600);
    } else if (window.speechSynthesis && speechSynthesis.speaking) {
      quiet();
    } else {
      speak(message.content);
    }
  });
  item.appendChild(tools);
}

function renderChat() {
  const list = $("messages");
  list.innerHTML = "";
  const messages = chat ? chat.messages : [];
  document.body.classList.toggle("kv-chat", messages.length > 0);
  for (const message of messages) list.appendChild(bubble(message));
  scrollDown();
}

function scrollDown() {
  const box = $("chat");
  box.scrollTop = box.scrollHeight;
}

function nameFrom(text) {
  const first = text.split(/[.!?\n]/).find((part) => part.trim()) || text; // the first sentence
  const words = first.replace(/\s+/g, " ").trim().split(" ").slice(0, 6).join(" ");
  const name = words.length > 34 ? words.slice(0, 34).replace(/\s\S*$/, "") : words;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function systemPrompt() {
  const lines = [SYSTEM, LENGTHS[settings.length], LANGUAGES[settings.language]];
  if (settings.name.trim()) lines.push(`The user's name is ${settings.name.trim()}. Use it sometimes, not in every message.`);
  if (settings.about.trim()) lines.push(`What the user wants you to know about them: ${settings.about.trim()}`);
  if (settings.memory && account.isPremium() && facts.length) {
    lines.push("What you remember about the user from earlier chats. Use it when it helps, without listing it, " +
      "and tell them if they ask what you remember:\n" + facts.map((fact) => `- ${fact.fact}`).join("\n"));
  }
  lines.push(`Today's date is ${today()}.`);
  return lines.filter(Boolean).join("\n");
}

function forKova(message, recentOne) {
  if (!message.file) return message.content;
  if (!recentOne) return `(The user sent the file ${message.file.name} here, earlier.)\n${message.content}`.trim();
  return `(The user sent the file ${message.file.name}. Its text:)\n${message.file.text}\n(End of the file.)\n\n` +
    (message.content || "Say in short what this file is about, and ask what they want to do with it.");
}

// The newest part of the chat that fits in what KOVA reads at once
function recent(messages, room) {
  const picked = [];
  let used = 0;
  for (let at = messages.length - 1; at >= 0; at -= 1) {
    const content = forKova(messages[at], messages.length - at <= 4);
    used += content.length;
    if (used > room && picked.length >= 1) break;
    picked.unshift({ role: messages[at].role, content: content.slice(-room) });
  }
  while (picked.length && picked[0].role !== "user") picked.shift(); // the model wants the user first
  return picked;
}

function options(deep) {
  return deep
    ? { temperature: 1.0, top_p: 0.95, presence_penalty: 1.5, max_tokens: 1600, extra_body: { enable_thinking: true } }
    : { temperature: 0.7, top_p: 0.8, presence_penalty: 1.5, max_tokens: 900, extra_body: { enable_thinking: false } };
}

let attached = null; // a text file waiting to be sent
let checking = false;
let spoke = false;

async function send(text, how = {}) {
  text = (text || "").trim();
  if (busy) return;
  if (!ready && waking) {
    toast("KOVA is waking up. Your message goes in a moment...");
    await waking.catch(() => {});
  }
  if (!ready) return;
  if (!text && !attached) return;
  if (checking) return;
  checking = true;
  const allowed = await account.useMessage(); // the server counts it, so the limit is the same everywhere
  checking = false;
  if (!allowed.allowed) {
    if (text && !$("text").value) $("text").value = text; // keep what you wrote for later
    openPremium("limit");
    return;
  }
  spoke = !!how.spoke;
  unlockSpeech();
  quiet();
  const file = attached;
  attached = null;
  $("attached").hidden = true;
  $("text").value = "";
  grow();

  if (!chat) {
    chat = { id: `${Date.now()}`, name: "", messages: [], updated: Date.now() };
    chats.unshift(chat);
  }
  const mine = { role: "user", content: text, time: Date.now() };
  if (file) mine.file = file;
  chat.messages.push(mine);
  chat.name ||= nameFrom(text || file.name);
  chat.updated = Date.now();
  await keep("chats", chat);
  document.body.classList.add("kv-chat");
  $("messages").appendChild(bubble(mine));
  renderChats();

  busy = true;
  setButton("stop");
  setState("thinking");
  const thinking = document.createElement("div");
  thinking.className = "thinking";
  const deep = settings.deep && account.isPremium();
  thinking.innerHTML = `<div class="bars"><i></i><i></i><i></i><i></i></div><span>${deep ? "Thinking deeply" : "Thinking"}</span>`;
  $("messages").appendChild(thinking);
  scrollDown();

  const reply = { role: "assistant", content: "", time: Date.now() };
  const history = recent(chat.messages, deep ? HISTORY * 0.6 : HISTORY);
  const system = { role: "system", content: systemPrompt() };
  let live = null;
  let raw = "";
  let painted = 0;
  let problem = null;
  try {
    await learning; // memory from the last answer finishes first
    const stream = await engine.chat.completions.create({ messages: [system, ...history], stream: true, ...options(deep) });
    for await (const piece of stream) {
      raw += (piece.choices[0] && piece.choices[0].delta && piece.choices[0].delta.content) || "";
      const shown = visible(raw);
      if (!shown) continue;
      reply.content = shown;
      if (!live) {
        thinking.remove();
        setState("writing");
        live = bubble(reply, true);
        $("messages").appendChild(live);
      }
      if (Date.now() - painted > 60) {
        painted = Date.now();
        live.querySelector(".words").innerHTML = markdown(shown);
        scrollDown();
      }
    }
  } catch (error) {
    problem = error;
  }
  thinking.remove();
  busy = false;
  setButton("send");
  setState("");

  reply.content = reply.content.trim();
  if (reply.content) {
    chat.messages.push(reply);
    chat.updated = Date.now();
    await keep("chats", chat);
    if (live) live.remove();
    $("messages").appendChild(bubble(reply));
    scrollDown();
    if (settings.speak === "Always" || (settings.speak === "When I talk" && spoke)) speak(reply.content);
    if (account.isPremium()) learning = learn(system, history, reply.content, text).catch(() => {});
    leftToday(allowed);
  } else {
    if (live) live.remove();
    toast(problem ? trouble(problem) : "KOVA gave no answer. Send your message again.", 6);
  }
}

function setButton(kind) {
  const button = $("send");
  button.classList.toggle("stop", kind === "stop");
  button.innerHTML = kind === "stop" ? ICONS.stop : ICONS.send;
  button.setAttribute("aria-label", kind === "stop" ? "Stop" : "Send");
}

$("ask").addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy) {
    try { engine.interruptGenerate(); } catch (error) { /* already stopped */ }
    return;
  }
  send($("text").value);
});

function grow() {
  const box = $("text");
  box.style.height = "auto";
  box.style.height = `${Math.min(box.scrollHeight, window.innerHeight * 0.34)}px`;
}
$("text").addEventListener("input", grow);
$("text").addEventListener("keydown", (event) => {
  // Enter sends on a computer keyboard; on a phone, the keyboard's send key does
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing && matchMedia("(pointer: fine)").matches) {
    event.preventDefault();
    $("ask").requestSubmit();
  }
});

// A text file to send with the next message
$("file").addEventListener("change", async () => {
  const file = $("file").files[0];
  $("file").value = "";
  if (!file) return;
  try {
    let text = (await file.text()).replace(/\r\n/g, "\n").trim();
    if (!text) throw new Error("empty");
    const cut = text.length > FILE_ROOM;
    text = text.slice(0, FILE_ROOM) + (cut ? "\n(The file is longer: this is only the beginning.)" : "");
    attached = { name: file.name, text };
    $("attached").innerHTML = `<span>📄 ${escape(file.name)}${cut ? " (only the beginning fits)" : ""}</span><button type="button" aria-label="Remove the file">${ICONS.close}</button>`;
    $("attached").hidden = false;
    $("attached").querySelector("button").onclick = () => { attached = null; $("attached").hidden = true; };
  } catch (error) {
    toast("KOVA can only read text files on the phone (like .txt or .md).");
  }
});

// ---------------------------------------------------------------- memory between chats

// Only messages that may say something about you: checking costs the phone a few seconds of work
const ABOUT_ME = /\b(yo|soy|mi|mis|me gusta|me encanta|tengo|vivo|estudio|trabajo|i am|i'm|my|i like|i love|i live|i study|i work|i have)\b/i;
function worth(words) {
  if (Object.values(STARTERS).includes(words)) return false;
  return REMEMBER_WORDS.test(words) || (words.trim().length >= 12 && ABOUT_ME.test(words));
}

async function learn(system, history, answer, words) {
  if (!settings.memory || !account.isPremium() || !worth(words) || !engine) return;
  const numbered = facts.map((fact, at) => `${at + 1}. ${fact.fact}`).join("\n") || "(nothing yet)";
  const reply = await engine.chat.completions.create({
    messages: [system, ...history, { role: "assistant", content: answer }, { role: "user", content: REMEMBER.replace("{facts}", numbered) }],
    temperature: 0.2, max_tokens: 120, extra_body: { enable_thinking: false },
  });
  const text = visible((reply.choices[0] && reply.choices[0].message && reply.choices[0].message.content) || "");
  const known = new Set(facts.map((fact) => plain(fact.fact)));
  const gone = new Set();
  const added = [];
  for (const line of text.split("\n").map((each) => each.trim())) {
    const forget = line.match(/^[-–]\s*(\d+)\.?$/);
    const fresh = line.match(/^\+\s*(.{3,200})$/);
    if (forget && +forget[1] >= 1 && +forget[1] <= facts.length) gone.add(facts[+forget[1] - 1].id);
    else if (fresh) {
      const fact = fresh[1].replace(/^["'“”\s]+|["'“”.\s]+$/g, "");
      if (fact && !known.has(plain(fact))) { known.add(plain(fact)); added.push(fact); }
    }
  }
  for (const id of gone) await drop("facts", id);
  for (const fact of added) await keep("facts", { fact, saved: today() });
  facts = await allOf("facts");
  while (facts.length > MOST_FACTS) await drop("facts", facts.shift().id);
  if (added.length) toast(`Remembered: ${added.join(" · ")}`);
  else if (gone.size) toast(`Forgot ${gone.size} old thing${gone.size > 1 ? "s" : ""}`);
}

// ---------------------------------------------------------------- chats, from the left

function openDrawer(open) {
  $("drawer").hidden = !open;
  if (open) { $("find").value = ""; renderChats(); }
}
$("menu").onclick = () => openDrawer(true);
$("shade").onclick = () => openDrawer(false);
$("new").onclick = () => newChat();
$("drawer-new").onclick = () => { newChat(); openDrawer(false); };
$("find").addEventListener("input", renderChats);

function newChat() {
  if (busy) return;
  chat = null;
  quiet();
  renderChat();
  greet();
}

function renderChats() {
  const words = plain($("find").value || "");
  const shown = chats
    .filter((each) => each.messages.length)
    .filter((each) => !words || plain(each.name + " " + each.messages.map((m) => m.content).join(" ")).includes(words))
    .sort((a, b) => b.updated - a.updated);
  $("chats-label").textContent = words ? (shown.length ? "Found" : "No chat has those words") : (shown.length ? "Your chats" : "No chats yet");
  $("chats").innerHTML = shown.map((each) =>
    `<button type="button" data-chat="${escape(each.id)}" class="${chat && chat.id === each.id ? "open" : ""}">${escape(each.name || "Chat")}</button>`).join("");
}

$("chats").addEventListener("click", (event) => {
  const button = event.target.closest("[data-chat]");
  if (!button || busy) return;
  chat = chats.find((each) => each.id === button.dataset.chat) || null;
  quiet();
  renderChat();
  openDrawer(false);
});

// ---------------------------------------------------------------- settings

function pick(name, label, values) {
  return `<label class="field">${label}</label><div class="choice" data-pick="${name}">${values.map((value) =>
    `<button type="button" data-value="${escape(value)}" aria-pressed="${settings[name] === value}">${escape(value)}</button>`).join("")}</div>`;
}
function toggle(name, label, help) {
  return `<div class="row"><div>${label}<small>${help}</small></div><button type="button" class="switch" role="switch" data-toggle="${name}" aria-checked="${!!settings[name]}" aria-label="${escape(label)}"></button></div>`;
}

async function renderSettings() {
  let space = "";
  try {
    const used = await navigator.storage.estimate();
    space = `KOVA uses ${(used.usage / 1e9).toFixed(1)} GB of this phone's space.`;
  } catch (error) { /* unknown */ }
  const brain = BRAINS[settings.brain] || BRAINS.normal;
  const premium = account.isPremium();
  $("settings-body").innerHTML = `
    ${await accountPart()}
    <div class="part">Brain</div>
    <p class="note">Now: <b>${brain.name}</b> (${brain.model}). ${space}</p>
    <div class="choice" data-brain-choice>${Object.entries(BRAINS).map(([key, each]) =>
      `<button type="button" data-brain="${key}" aria-pressed="${key === settings.brain}" class="${needsPremium(key) ? "locked" : ""}">${each.name}${needsPremium(key) ? " 🔒" : ""}</button>`).join("")}</div>
    <p class="note">Changing it downloads the new brain and deletes the old one.</p>

    <div class="part">Answers</div>
    ${pick("length", "Answer length", Object.keys(LENGTHS))}
    ${pick("language", "Language", Object.keys(LANGUAGES))}
    ${premium ? toggle("deep", "Think more", "Better for math, logic and hard questions. Much slower on a phone.")
    : locked("think", "Think more", "Better for math, logic and hard questions. Premium.")}

    <div class="part">Voice</div>
    <p class="note">Press the microphone and talk. Your phone turns your voice into text (usually online). The answers are read by the phone's own voices.</p>
    ${pick("speak", "Read answers aloud", ["When I talk", "Always", "Never"])}
    ${pick("voice", "I talk in", Object.keys(VOICES))}

    <div class="part">Memory</div>
    ${premium ? toggle("memory", "Remember things between chats", "KOVA keeps short facts about you and uses them in every chat. They stay on this phone.")
    : locked("memory", "Remember things between chats", "KOVA keeps short facts about you and uses them in every chat. Premium.")}
    <div id="facts">${facts.length ? facts.map((fact) =>
      `<div class="fact"><span>${escape(fact.fact)}</span><button type="button" data-forget="${fact.id}" aria-label="Forget this">${ICONS.close}</button></div>`).join("")
      : '<p class="note">Nothing yet. Tell KOVA about you, or say "remember that...".</p>'}</div>
    ${facts.length ? '<button type="button" class="danger" data-forget-all>Forget everything</button>' : ""}

    <div class="part">About you</div>
    <label class="field" for="set-name">Your name</label>
    <input id="set-name" maxlength="40" placeholder="What should KOVA call you?" value="${escape(settings.name)}">
    <label class="field" for="set-about">What should KOVA know about you?</label>
    <textarea id="set-about" maxlength="600" placeholder="For example: I like games and I'm learning to code.">${escape(settings.about)}</textarea>

    <div class="part">Look</div>
    ${pick("color", "Orb color", COLORS)}
    ${pick("size", "Text size", ["Small", "Normal", "Big"])}
    ${toggle("dark", "Dark mode", "Pure black, without the space colors.")}
    ${toggle("animations", "Animations", "Turn this off to save battery.")}

    <div class="part">Chats</div>
    ${chat && chat.messages.length ? '<button type="button" class="danger" data-delete-chat>Delete this chat</button>' : ""}
    <button type="button" class="danger" data-delete-all>Delete all chats</button>

    <div class="part">Install</div>
    <p class="note">${installHelp()}</p>`;
}

function installHelp() {
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) return "KOVA is installed on this phone.";
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "In Safari, tap Share (the square with an arrow), then <b>Add to Home Screen</b>.";
  return "In Chrome, open the menu (⋮) and tap <b>Install app</b> or <b>Add to Home screen</b>.";
}

$("open-settings").onclick = async () => {
  openDrawer(false);
  await renderSettings();
  $("settings").hidden = false;
};
$("done").onclick = () => {
  $("settings").hidden = true;
  greet();
};

// Your name and what KOVA should know: kept as you type
$("settings-body").addEventListener("input", (event) => {
  if (event.target.id === "set-name") settings.name = event.target.value.trim();
  else if (event.target.id === "set-about") settings.about = event.target.value.trim();
  else return;
  saveSettings();
});

$("settings-body").addEventListener("click", async (event) => {
  const target = event.target.closest("button");
  if (!target) return;
  const group = target.closest("[data-pick]");
  if (group) {
    settings[group.dataset.pick] = target.dataset.value;
    for (const each of group.children) each.setAttribute("aria-pressed", each === target);
    saveSettings();
  } else if (target.dataset.toggle) {
    settings[target.dataset.toggle] = !settings[target.dataset.toggle];
    target.setAttribute("aria-checked", settings[target.dataset.toggle]);
    saveSettings();
  } else if (target.dataset.locked) {
    openPremium(target.dataset.locked);
  } else if (target.dataset.account) {
    await accountAction(target.dataset.account, target);
  } else if (target.dataset.brain) {
    if (target.dataset.brain === settings.brain) return;
    if (needsPremium(target.dataset.brain)) return openPremium("smart");
    if (busy) return toast("Wait until KOVA finishes its answer.");
    $("settings").hidden = true;
    chosen = target.dataset.brain;
    ready = false;
    showSetup(`Switch to the ${BRAINS[chosen].name} brain? It's a new download.`);
  } else if (target.dataset.forget) {
    await drop("facts", +target.dataset.forget);
    facts = await allOf("facts");
    renderSettings();
  } else if ("forgetAll" in target.dataset) {
    for (const fact of facts) await drop("facts", fact.id);
    facts = [];
    renderSettings();
    toast("KOVA forgot everything about you.");
  } else if ("deleteChat" in target.dataset) {
    await drop("chats", chat.id);
    chats = chats.filter((each) => each.id !== chat.id);
    chat = null;
    $("settings").hidden = true;
    renderChat();
    renderChats();
  } else if ("deleteAll" in target.dataset) {
    if (!target.dataset.sure) {
      target.dataset.sure = "1";
      target.textContent = "Tap again to delete every chat";
      return;
    }
    for (const each of chats) await drop("chats", each.id);
    chats = [];
    chat = null;
    $("settings").hidden = true;
    renderChat();
    renderChats();
  }
});

// ---------------------------------------------------------------- Premium and the account

const needsPremium = (brain) => brain === "smart" && !account.isPremium();

function locked(why, label, help) {
  return `<div class="row"><div>${label} <em class="badge">Premium</em><small>${help}</small></div><button type="button" class="switch locked" data-locked="${why}" aria-checked="false" aria-label="${escape(label)}: Premium"></button></div>`;
}

const REASONS = {
  limit: () => `You used today's ${account.plan().limit} free messages. They come back at ${account.resetTime()}, or get Premium for unlimited messages.`,
  smart: () => "The Smart brain is part of Premium.",
  think: () => "Think more is part of Premium.",
  memory: () => "Memory between chats is part of Premium.",
  plan: () => "Everything KOVA can do, without limits.",
};

function openPremium(why = "plan") {
  $("premium-why").textContent = (REASONS[why] || REASONS.plan)();
  $("premium-lock").hidden = why !== "limit";
  $("premium-price").textContent = account.options.price;
  $("premium-small").textContent = why === "limit" ? "Your free messages come back every day." : "";
  $("buy").disabled = false;
  $("buy").textContent = "Get Premium";
  $("premium").hidden = false;
}
$("premium-close").onclick = () => ($("premium").hidden = true);

$("buy").onclick = async () => {
  $("buy").disabled = true;
  $("buy").textContent = "Opening the payment page...";
  try {
    location.assign(await account.checkoutUrl()); // Polar's page. When you finish, it comes back to KOVA.
  } catch (error) {
    $("buy").disabled = false;
    $("buy").textContent = "Get Premium";
    toast(navigator.onLine ? `Couldn't open the payment page: ${error.message}` : "Connect to the internet to get Premium.", 6);
  }
};

$("restore").onclick = async () => {
  try {
    const now = await account.refresh();
    if (now.premium) {
      $("premium").hidden = true;
      toast("Premium is on. Thank you!");
      afterPlanChange();
    } else {
      toast("No payment found yet. If you just paid, wait a minute and try again.", 6);
    }
  } catch (error) {
    toast("Couldn't check right now. Connect to the internet and try again.", 6);
  }
};

function leftToday(state) {
  if (!account.accountsOn || state.premium) return;
  const left = state.limit - state.used;
  if (left <= 3) toast(left > 0 ? `${left} free message${left === 1 ? "" : "s"} left today` : "That was your last free message today", 4);
}

function afterPlanChange() {
  if (!$("settings").hidden) renderSettings();
  if (!$("setup").hidden) showSetup();
}

async function accountPart() {
  if (!account.accountsOn) return '<div class="part">Account</div><p class="note">Accounts are off: everything is unlocked. Fill in config.js to turn on sign-in and Premium.</p>';
  const user = await account.currentUser();
  const now = account.plan();
  return `<div class="part">Account</div>
    <div class="row"><div>${escape((user && user.email) || "Signed in")}
      <small>${now.premium ? "KOVA Premium" + (now.until ? ` · renews or ends on ${new Date(now.until).toLocaleDateString()}` : "")
        : `Free · ${Math.max(0, now.limit - now.used)} of ${now.limit} messages left today`}</small></div>
      ${now.premium ? "" : '<em class="badge">Free</em>'}</div>
    <div class="choice">
      ${now.premium ? '<button type="button" data-account="manage">Manage Premium</button>' : '<button type="button" data-account="premium">Get Premium</button>'}
      <button type="button" data-account="signout">Sign out</button>
    </div>
    <button type="button" class="danger" data-account="delete">Delete my account</button>`;
}

async function accountAction(what, button) {
  if (what === "premium") return openPremium("plan");
  if (what === "manage") {
    try { location.assign(await account.manageUrl()); } catch (error) { toast(`Couldn't open it: ${error.message}`, 6); }
    return;
  }
  if (what === "signout") {
    await account.signOut();
    $("settings").hidden = true;
    showSignIn();
    return;
  }
  if (what === "delete") {
    if (!button.dataset.sure) {
      button.dataset.sure = "1";
      button.textContent = "Tap again: this deletes your account and your Premium";
      return;
    }
    try {
      await account.deleteAccount();
      $("settings").hidden = true;
      toast("Your account is deleted. Your chats are still on this phone.", 6);
      showSignIn();
    } catch (error) {
      toast(`Couldn't delete it: ${error.message}`, 6);
    }
  }
}

let waitingForSignIn = false;
function showSignIn(note = "") {
  show("signin");
  if (!waitingForSignIn) { // when you finish signing in, KOVA goes on by itself
    waitingForSignIn = true;
    account.onChange((event, person) => { if (person && !$("signin").hidden) proceed(); });
  }
  $("with-google").hidden = !account.options.google;
  $("with-apple").hidden = !account.options.apple;
  $("email-form").hidden = !account.options.email;
  $("or").hidden = !account.options.email || !(account.options.google || account.options.apple);
  $("code-form").hidden = true;
  showAgreement();
  if (note) toast(note, 6);
}

for (const [button, provider] of [["with-google", "google"], ["with-apple", "apple"]]) {
  $(button).onclick = async () => {
    if (needsAgreement("signin")) return;
    try { await account.signIn(provider); } catch (error) { toast(`Couldn't sign in: ${error.message}`, 6); }
  };
}

let codeEmail = "";
$("email-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (needsAgreement("signin")) return;
  codeEmail = $("email").value.trim();
  const button = $("email-form").querySelector("button");
  button.disabled = true;
  try {
    await account.sendCode(codeEmail);
    $("email-form").hidden = true;
    $("code-form").hidden = false;
    $("code-hint").textContent = `We sent an email to ${codeEmail}. Type the code here, or open the link in the email.`;
    $("code").focus();
  } catch (error) {
    toast(`Couldn't send it: ${error.message}`, 6);
  } finally {
    button.disabled = false;
  }
});
$("code-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await account.checkCode(codeEmail, $("code").value.replace(/\s/g, ""));
  } catch (error) {
    toast("That code didn't work. Check it, or ask for a new one.", 6);
  }
});
$("code-back").onclick = () => { $("code-form").hidden = true; $("email-form").hidden = false; };

// ---------------------------------------------------------------- voice

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const PROBLEMS = {
  "not-allowed": "Allow the microphone for KOVA in the phone's settings.",
  "service-not-allowed": "This phone doesn't let KOVA turn voice into text here. Try opening KOVA in Chrome or Safari.",
  "no-speech": "I didn't hear anything. Press the microphone and talk.",
  "audio-capture": "No microphone found.",
  network: "Turning voice into text needs the internet. You can still write to KOVA.",
};
let listener = null;

function hearing(text, seconds = 0) {
  const box = $("hearing");
  box.textContent = text;
  box.hidden = !text;
  clearTimeout(hearing.timer);
  if (seconds) hearing.timer = setTimeout(() => (box.hidden = true), seconds * 1000);
}

$("mic").onclick = () => {
  unlockSpeech();
  if (window.speechSynthesis && speechSynthesis.speaking) { quiet(); return; }
  if (listener) { listener.stop(); return; }
  if (!Recognition) { hearing("This browser can't turn voice into text. You can still write to KOVA.", 5); return; }
  const now = new Recognition();
  now.lang = VOICES[settings.voice] || "es-MX";
  now.interimResults = true;
  now.continuous = false;
  let heard = "", problem = "";
  now.onresult = (event) => {
    heard = Array.from(event.results).map((result) => result[0].transcript).join("");
    hearing(heard);
  };
  now.onerror = (event) => (problem = PROBLEMS[event.error] || `Voice stopped: ${event.error}`);
  now.onend = () => {
    listener = null;
    $("mic").classList.remove("on");
    document.body.classList.remove("kv-listening");
    if (heard.trim()) {
      hearing("", 0);
      send(heard, { spoke: true });
    } else {
      hearing(problem || PROBLEMS["no-speech"], 5);
    }
  };
  listener = now;
  $("mic").classList.add("on");
  document.body.classList.add("kv-listening");
  hearing("Listening...");
  try { now.start(); } catch (error) { now.onend(); }
};

let unlocked = false;
function unlockSpeech() {
  // iPhones only let a page talk after a tap: an empty word, said during the tap, opens the way
  if (unlocked || !window.speechSynthesis) return;
  unlocked = true;
  try { speechSynthesis.speak(new SpeechSynthesisUtterance("")); } catch (error) { /* fine */ }
}

function quiet() {
  if (window.speechSynthesis) speechSynthesis.cancel();
  document.body.classList.remove("kv-speaking");
}

function bestVoice(lang) {
  const base = lang.slice(0, 2);
  const near = ["mx", "us", "419", "bo", "co", "ar", "cl", "pe"];
  const score = (voice) => {
    const name = voice.name.toLowerCase(), code = voice.lang.toLowerCase().replace("_", "-");
    return (code === lang.toLowerCase() ? 3 : 0) + (/natural|neural|premium|enhanced|online/.test(name) ? 6 : 0) +
      (/google|siri/.test(name) ? 3 : 0) + (base === "es" && near.some((place) => code.endsWith(place)) ? 2 : 0);
  };
  return speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith(base)).sort((a, b) => score(b) - score(a))[0];
}

function speakable(text) {
  return text.replace(/```[\s\S]*?```/g, " (code) ").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>|~]+/g, "").replace(/^\s*[-•]\s+/gm, "").replace(/[ \t]+/g, " ").trim().slice(0, 4000);
}

function speak(text, tries = 0) {
  if (!window.speechSynthesis || !text) return;
  if (!speechSynthesis.getVoices().length && tries < 10) { setTimeout(() => speak(text, tries + 1), 300); return; }
  quiet();
  const lang = settings.language === "English" ? "en-US" : settings.language === "Español" ? "es-MX" : VOICES[settings.voice] || "es-MX";
  const voice = bestVoice(lang);
  const pieces = (speakable(text).match(/[^.!?¡¿\n]{1,220}(?:[.!?]+|\n+|$)/g) || [text]).map((piece) => piece.trim()).filter(Boolean);
  pieces.forEach((piece, at) => {
    const line = new SpeechSynthesisUtterance(piece);
    line.lang = voice ? voice.lang : lang;
    try { if (voice) line.voice = voice; } catch (error) { /* the phone picks one */ }
    line.rate = 1.04;
    if (at === 0) line.onstart = () => document.body.classList.add("kv-speaking");
    if (at === pieces.length - 1) line.onend = line.onerror = () => document.body.classList.remove("kv-speaking");
    speechSynthesis.speak(line);
  });
}

// ---------------------------------------------------------------- starting

let started = false;
async function start() {
  look();
  if (started) return proceed();
  started = true;
  if ("serviceWorker" in navigator && !window.KOVA_TEST_ENGINE) {
    navigator.serviceWorker.register("sw.js").catch(() => { /* still works, just not offline */ });
  }
  try {
    await openStore();
    chats = await allOf("chats");
    facts = await allOf("facts");
  } catch (error) {
    toast("This browser can't keep your chats (private mode?). They will be lost when you close it.", 7);
  }
  return proceed();
}

async function proceed() {
  if (account.accountsOn) {
    account.init();
    const user = await account.currentUser();
    if (!user) {
      showSignIn();
      return;
    }
    if (agreed() && settings.acceptedSent !== TERMS) {
      account.rememberTerms(TERMS).then(() => { settings.acceptedSent = TERMS; saveSettings(); }).catch(() => {});
    }
    const thanks = new URLSearchParams(location.search).get("premium") === "thanks"; // back from paying
    if (thanks) history.replaceState(null, "", location.pathname);
    const checked = thanks ? account.refresh() : account.status();
    checked.then((now) => {
      if (thanks && now.premium) toast("Premium is on. Thank you!");
      afterPlanChange();
    }).catch(() => {});
  }
  gpu = await checkGpu();
  if (!gpu.ok) {
    show("cannot");
    $("cannot-detail").textContent = gpu.reason || "";
    return;
  }
  if (!agreed() || !settings.downloaded || !BRAINS[settings.brain] || settings.downloaded !== modelId(settings.brain)) {
    showSetup();
    return;
  }
  openApp(); // the chat shows at once, and KOVA wakes up behind it
  hearing("Waking up KOVA...");
  try {
    waking = load(settings.brain, (report) => hearing(progressText(report).text));
    await waking;
    ready = true;
    hearing("", 0);
  } catch (error) {
    hearing("", 0);
    showSetup(trouble(error));
  }
}

start();
