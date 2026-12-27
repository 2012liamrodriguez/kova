// KOVA's documents on the phone: PDF, Word, PowerPoint and text files, the same as on the PC.
// The file never leaves the phone: KOVA keeps only its text, in the chat.
// A long file doesn't fit in what KOVA reads at once, so for every question it reads the
// beginning of the file plus the parts that talk about what you asked.

const TEXT = ["txt", "md", "csv", "json", "py", "js", "ts", "html", "css", "xml", "log", "ini", "yaml", "yml",
  "java", "c", "cpp", "cs", "sql", "bat", "ps1", "rtf"];
export const KINDS = ["pdf", "docx", "pptx", ...TEXT];
export const ACCEPT = KINDS.map((kind) => "." + kind).join(",");
const MOST = 400000; // letters kept from a very long file
const PIECE = 900; // letters in each part of a long file
const START = 1600; // letters from the beginning that KOVA always reads

export class CantRead extends Error {}

const kindOf = (name) => (name.toLowerCase().match(/\.([a-z0-9]+)$/) || [, ""])[1];
export const canRead = (name) => KINDS.includes(kindOf(name));

function decode(bytes) {
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) {
    return new TextDecoder(bytes[0] === 0xff ? "utf-16le" : "utf-16be").decode(bytes.subarray(2)); // Notepad's "Unicode"
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  } catch (error) {
    return new TextDecoder("windows-1252").decode(bytes); // older Windows files
  }
}

const unescapeXml = (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(+code)).replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&amp;/g, "&");
function xmlText(xml, paragraph, tab) {
  xml = xml.replace(paragraph, "\n");
  if (tab) xml = xml.replace(tab, "\t");
  return unescapeXml(xml.replace(/<[^>]+>/g, ""));
}

let zipLibrary = null;
function zip() {
  zipLibrary ||= new Promise((done, fail) => {
    if (window.JSZip) return done(window.JSZip);
    const script = document.createElement("script");
    script.src = new URL("./lib/jszip.min.js", import.meta.url).href;
    script.onload = () => done(window.JSZip);
    script.onerror = () => { zipLibrary = null; fail(new CantRead("KOVA couldn't load its Word and PowerPoint reader")); };
    document.head.appendChild(script);
  });
  return zipLibrary;
}

async function word(bytes) {
  const file = await (await zip()).loadAsync(bytes);
  const main = file.file("word/document.xml");
  if (!main) throw new CantRead("this Word file looks broken");
  return { text: xmlText(await main.async("string"), /<\/w:p>/g, /<w:tab\/>/g), pages: null };
}

async function slides(bytes) {
  const deck = await (await zip()).loadAsync(bytes);
  const names = Object.keys(deck.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => +a.match(/(\d+)\.xml$/)[1] - +b.match(/(\d+)\.xml$/)[1]);
  const parts = [];
  for (const [at, name] of names.entries()) {
    parts.push(`[Slide ${at + 1}]\n${xmlText(await deck.file(name).async("string"), /<\/a:p>/g).trim()}`);
  }
  return { text: parts.join("\n\n"), pages: names.length };
}

let pdfLibrary = null;
async function pdf(bytes) {
  pdfLibrary ||= import("./lib/pdf/pdf.min.mjs").then((library) => {
    library.GlobalWorkerOptions.workerSrc = new URL("./lib/pdf/pdf.worker.min.mjs", import.meta.url).href;
    return library;
  });
  const library = await pdfLibrary;
  let reader;
  try {
    reader = await library.getDocument({ data: bytes, cMapUrl: new URL("./lib/pdf/cmaps/", import.meta.url).href, cMapPacked: true }).promise;
  } catch (error) {
    if (/password/i.test(error && (error.name + error.message))) throw new CantRead("the PDF has a password");
    throw new CantRead("this PDF looks broken");
  }
  const pages = [];
  let letters = 0;
  for (let number = 1; number <= reader.numPages && letters < MOST; number += 1) {
    const page = await reader.getPage(number);
    const content = await page.getTextContent();
    let text = "";
    for (const item of content.items) text += (item.str || "") + (item.hasEOL ? "\n" : " ");
    text = text.replace(/[ \t]+/g, " ").trim();
    letters += text.length;
    pages.push(`[Page ${number}]\n${text}`);
  }
  const real = pages.join("\n").replace(/\[Page \d+\]|\s/g, "").length;
  if (real < 40 * Math.max(1, Math.min(reader.numPages, 3))) {
    throw new CantRead("the PDF has only pictures of pages (it was scanned). Send a photo of the page instead, and KOVA can look at it");
  }
  return { text: pages.join("\n\n"), pages: reader.numPages };
}

// The text of a file: { name, text, pages, letters }
export async function read(file) {
  const kind = kindOf(file.name);
  const bytes = new Uint8Array(await file.arrayBuffer());
  let found;
  if (kind === "pdf") found = await pdf(bytes);
  else if (kind === "docx") found = await word(bytes);
  else if (kind === "pptx") found = await slides(bytes);
  else if (TEXT.includes(kind)) found = { text: decode(bytes), pages: null };
  else throw new CantRead(kind ? `KOVA can't read .${kind} files` : "KOVA can't read this kind of file");
  let text = found.text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) throw new CantRead("the file is empty");
  const cut = text.length > MOST;
  if (cut) text = text.slice(0, MOST);
  return { name: file.name, text, pages: found.pages, letters: text.length, cut };
}

export function size(document) {
  if (document.pages) return `${document.pages} ${/\.pptx$/i.test(document.name) ? "slides" : "pages"}`;
  return `${Math.max(1, Math.round((document.letters || document.text.length) / 1000))}k letters`;
}

const wordsIn = (text) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).map((word) => word.slice(0, 6)));

// What KOVA reads from a file for this question: all of it if it fits,
// otherwise the beginning plus the parts about the question.
export function excerpt(document, question, room) {
  const text = document.text;
  if (text.length <= room) return text;
  const start = text.slice(0, START), rest = text.slice(START);
  const pieces = [];
  for (let at = 0; at < rest.length; at += PIECE) pieces.push(rest.slice(at, at + PIECE));
  const keys = wordsIn(question || "");
  const found = pieces.map((piece) => { const has = wordsIn(piece); return [...keys].filter((key) => has.has(key)); });
  const seen = new Map();
  for (const words of found) for (const word of words) seen.set(word, (seen.get(word) || 0) + 1);
  const scores = found.map((words) => words.reduce((sum, word) => sum + 1 / seen.get(word), 0)); // rare words count more
  const canTake = Math.max(1, Math.floor((room - START) / (PIECE + 10)));
  let chosen;
  if (Math.max(0, ...scores) >= 0.34) { // the question talks about something specific in the file
    chosen = pieces.map((_, at) => at).sort((a, b) => scores[b] - scores[a]).slice(0, canTake).sort((a, b) => a - b);
  } else { // a general question, like "summarize it": parts from all over the file
    const step = pieces.length / canTake;
    chosen = [...new Set(Array.from({ length: canTake }, (_, at) => Math.floor(at * step)))];
  }
  const parts = [start];
  let last = -2;
  for (const at of chosen) {
    parts.push(at === last + 1 ? pieces[at] : "[...]\n" + pieces[at]);
    last = at;
  }
  return `(This is only part of the file: it is long, ${size(document)} in total.)\n${parts.join("\n")}\n[...]`;
}
