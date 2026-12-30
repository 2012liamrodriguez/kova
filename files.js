// KOVA makes files: Word, PowerPoint, Excel and PDF (Premium).
// The brain writes the content in a simple text form (like Markdown), and this file turns it into a real
// file, right on the phone. Nothing goes to a server. The helpers load only the first time they're used:
// JSZip (KOVA already has it, for reading files), PptxGenJS (PowerPoint) and jsPDF (PDF).

export const KINDS = {
  docx: { name: "Word", en: "document", es: "documento", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  pptx: { name: "PowerPoint", en: "presentation", es: "presentación", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation" },
  xlsx: { name: "Excel", en: "spreadsheet", es: "hoja de cálculo", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  pdf: { name: "PDF", en: "PDF", es: "PDF", mime: "application/pdf" },
};

// KOVA's colors
const INK = "07060F", BOX = "17142B", EDGE = "37334F", TEXT = "F1F0FA", QUIET = "ABA8C4";
const VIOLET = "5B3BEA", BLUE = "2563C9", GLOW = "7C8CFF", PINK = "E05CFF", DARK = "1C1A2E";

// ---------------------------------------------------------------- knowing when you want a file

const NOUNS = {
  pptx: "presentaci[oó]n(es)?|power ?points?|pptx?|diapositivas?|slides?(how)?|deck",
  xlsx: "excel|xlsx|hojas? de c[aá]lculo|spreadsheets?|planillas?",
  pdf: "pdf",
  docx: "word|docx?|documentos?|documents?",
};
const GENERIC = /^(documentos?|documents?)$/i; // "a document" asks for Word only with a word like make or write
const MAKE = "make|create|write|generate|build|prepare|design|draft|turn|convert|export|save|put|" +
  "haz|hazme|h[aá]zmel[oa]|hacer|hacerme|hacerlo|crea|cr[eé]ame|crear|escribe|escr[ií]beme|escribir|genera|gen[eé]rame|generar|" +
  "prepara|prep[aá]rame|preparar|redacta|red[aá]ctame|redactar|arma|[aá]rmame|armar|dise[nñ]a|dis[eé][nñ]ame|pasa|p[aá]sal[oa]|p[aá]samel[oa]|pasar|" +
  "convierte|convi[eé]rtel[oa]|convertir|pon|p[oó]nl[oa]|ponerlo|guarda|gu[aá]rdal[oa]|exporta|exp[oó]rtal[oa]";
const WANT = "give me|send me|i want|i need|i'd like|dame|d[aá]mel[oa]|quiero|necesito|env[ií]ame|m[aá]ndame";
const VERB = new RegExp(`\\b(${MAKE}|${WANT})\\b`, "i");
const MAKE_VERB = new RegExp(`\\b(${MAKE})\\b`, "i");
const ANY_NOUN = Object.values(NOUNS).join("|");
const NOUN = new RegExp(`\\b(${ANY_NOUN})\\b`, "gi");
// "pásalo a PDF", "en Word", "as a PowerPoint": the file after these words is the one wanted
const TARGET = new RegExp(`\\b(en|in|as|como|a|to|into) (un |una |a |an |el |la |formato |format )?(${ANY_NOUN})\\b`, "gi");
// "este PDF", "the document", "mi Excel": a file you already have, not a new one
const SOURCE = /\b(este|esta|ese|esa|estos|el|la|los|las|mi|mis|tu|tus|su|del|de|this|that|these|the|my|your|his|her|their|of)\s+$/i;
const NOT_A_FILE = /\b(c[oó]mo (se )?(hago|hacer|puedo|creo|crear|abro|abrir|uso|usar|pongo|poner)|how (do|to|can|should|would) (i|you|we)?|qu[eé] (es|son)|what (is|are|'s)|ideas?|tips|consejos?|temas? (para|de)|topics? for|what should|tengo un problema|i have a problem|no (me )?(abre|funciona)|doesn'?t (open|work))\b/i;
const PICTURES = /\b(imagen(es)?|images?|pictures?|photos?|fotos?|dibujos?|drawings?|ilustraci[oó]n(es)?|illustrations?|logos?|wallpapers?|p[oó]sters?|[ií]conos?|icons?)\b/i;
// Changing a file KOVA just made: "make it shorter", "add a slide", "ahora en PDF"
const CHANGE_FILE = /\b(hazl[oa]|ponle|p[oó]nle|c[aá]mbia\w*|agr[eé]ga(le)?|a[nñ][aá]de(le)?|qu[ií]ta(le)?|quita|corrige|arregla|mejora(lo|la)?|traduce(lo|la)?|resume(lo|la)?|ac[oó]rta(lo|la)?|al[aá]rga(lo|la)?|make it|change|add|remove|fix|improve|shorter|longer|translate|m[aá]s (corto|corta|largo|larga|simple|formal|bonit[oa])|another slide|otra diapositiva|otra vez|again)\b/i;

const kindOfNoun = (noun) => Object.keys(NOUNS).find((kind) => new RegExp(`^(${NOUNS[kind]})$`, "i").test(noun.trim()));

// "docx", "pptx", "xlsx", "pdf", or null. lastFile is the file KOVA made in its last answer, if any.
export function wanted(words, lastFile = null) {
  words = (words || "").trim();
  if (!words || NOT_A_FILE.test(words)) return null;
  const verb = VERB.exec(words);
  const picture = PICTURES.exec(words);
  // 1. "pásalo a PDF", "escríbelo en Word", "ahora en Excel"
  let target = null, targetAt = -1;
  for (const found of words.matchAll(TARGET)) { target = kindOfNoun(found[3]); targetAt = found.index; }
  const short = words.split(/\s+/).length <= 6;
  if (target && (verb || lastFile || short) && !(picture && picture.index < targetAt && (!verb || verb.index < picture.index))) return target;
  // 2. "hazme una presentación", "make an Excel", "quiero un PDF": a new file, not one you have ("este PDF")
  if (verb) {
    for (const found of words.matchAll(NOUN)) {
      if (found.index < verb.index) continue;
      if (SOURCE.test(words.slice(0, found.index))) continue;
      if (GENERIC.test(found[1]) && !MAKE_VERB.test(words.slice(0, found.index))) continue;
      if (picture && picture.index < found.index) return null; // "make a picture for my presentation" is a picture
      if (found.index - (verb.index + verb[0].length) > 70) break;
      return kindOfNoun(found[1]);
    }
  }
  // 3. "make it shorter", "add a slide about Mars" right after KOVA made a file
  if (lastFile && CHANGE_FILE.test(words)) return lastFile.kind;
  return null;
}

// What KOVA asks the brain to write
export function prompt(kind) {
  const common = "Write real, complete content (no placeholders like [Name] unless the user must fill them in), in the user's language. " +
    "Use the chat and any file the user sent. If the user wants changes to a file you made, write the whole new version. Write only the content, with no words before or after it.";
  if (kind === "pptx") {
    return `\n\n(Don't chat. The user wants a PowerPoint presentation, and the app turns what you write now into the slides. Use exactly this form:
# Title of the presentation
One short subtitle line
## Title of a slide
- A short point, under 15 words
- 3 to 5 points on each slide
> One or two sentences the presenter can say on this slide
Make 6 to 10 slides unless the user asks for another number. A slide can have a small table in Markdown (| a | b |) instead of points. The last slide sums up. ${common})`;
  }
  if (kind === "xlsx") {
    return `\n\n(Don't chat. The user wants an Excel spreadsheet, and the app turns what you write now into it. Use exactly this form:
# Title of the spreadsheet
## Name of a sheet
| Column | Column | Column |
|---|---|---|
| value | value | value |
Write numbers as numbers (1200, 45.50, $45.50, 15%), not in words. Row 1 is the header, so the first data row is row 2. For totals you can use formulas like =SUM(B2:B9) or =B2*C2. Use one sheet unless more sheets help. ${common})`;
  }
  return `\n\n(Don't chat. The user wants a ${kind === "pdf" ? "PDF" : "Word"} document, and the app turns what you write now into it. Use exactly this form:
# Title of the document
A short opening paragraph.
## A section heading
Paragraphs. Lists with "- " or "1. ". **Bold** for key words. A table in Markdown (| a | b |) only if it helps.
About 400 to 900 words unless the user asks for another length. Letters, CVs and forms follow their usual layout. ${common})`;
}

// ---------------------------------------------------------------- reading what the brain wrote

const tidy = (text) => text.replace(/\s+/g, " ").trim();
const noMarks = (text) => tidy(text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,;:!?]|$)/g, "$1$2").replace(/`([^`]+)`/g, "$1"));
const isRow = (line) => /^\s*\|.*\|\s*$/.test(line) || (/\|/.test(line) && line.split("|").length >= 3 && !/^\s*[-*]\s/.test(line));
const isRule = (line) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
const cellsOf = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => noMarks(cell));

// Pieces of text with bold and italic: [{ text, bold, italic }]
export function runs(text) {
  const out = [];
  const pattern = /\*\*(.+?)\*\*|__(.+?)__|(?:^|(?<=[\s(]))\*([^*\s][^*]*?)\*(?=[\s).,;:!?]|$)|`([^`]+)`/g;
  let last = 0, found;
  while ((found = pattern.exec(text))) {
    if (found.index > last) out.push({ text: text.slice(last, found.index) });
    if (found[1] || found[2]) out.push({ text: found[1] || found[2], bold: true });
    else if (found[3]) out.push({ text: found[3], italic: true });
    else out.push({ text: found[4] });
    last = pattern.lastIndex;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.map((run) => ({ ...run, text: run.text.replace(/\s+/g, " ") })).filter((run) => run.text);
}

// The brain's text as blocks: { title, blocks: [{ type: "h", level, text } | { type: "p", text } |
// { type: "ul" | "ol", items } | { type: "table", rows } | { type: "note", text }] }
export function parse(raw) {
  const lines = String(raw || "").replace(/\r/g, "").replace(/<think>[\s\S]*?<\/think>/g, "").split("\n");
  const blocks = [];
  let title = "";
  let paragraph = null;
  const end = () => { paragraph = null; };
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at].replace(/\s+$/, "");
    const trimmed = line.trim();
    if (!trimmed || /^```/.test(trimmed) || /^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { end(); continue; }
    let found;
    if ((found = trimmed.match(/^(#{1,6})\s*(.+?)\s*#*$/))) {
      end();
      const text = noMarks(found[2]);
      if (found[1].length === 1 && !title) title = text;
      else blocks.push({ type: "h", level: Math.min(Math.max(found[1].length - 1, 1), 3), text });
      continue;
    }
    if (isRow(trimmed)) {
      end();
      const rows = [];
      while (at < lines.length && lines[at].trim() && isRow(lines[at].trim())) {
        if (!isRule(lines[at])) rows.push(cellsOf(lines[at]));
        at += 1;
      }
      at -= 1;
      const width = Math.max(...rows.map((row) => row.length));
      if (rows.length) blocks.push({ type: "table", rows: rows.map((row) => [...row, ...Array(width - row.length).fill("")]) });
      continue;
    }
    if (isRule(trimmed)) continue;
    if ((found = line.match(/^(\s*)[-*•+]\s+(.*)$/))) {
      end();
      const item = { text: tidy(found[2]), deep: found[1].length >= 2 };
      const before = blocks[blocks.length - 1];
      if (before && before.type === "ul") before.items.push(item); else blocks.push({ type: "ul", items: [item] });
      continue;
    }
    if ((found = line.match(/^(\s*)(\d{1,3})[.)]\s+(.*)$/))) {
      end();
      const item = { text: tidy(found[3]), deep: found[1].length >= 2 };
      const before = blocks[blocks.length - 1];
      if (before && before.type === "ol") before.items.push(item); else blocks.push({ type: "ol", items: [item] });
      continue;
    }
    if ((found = trimmed.match(/^>\s?(.*)$/))) {
      end();
      const before = blocks[blocks.length - 1];
      if (before && before.type === "note") before.text += " " + tidy(found[1]); else blocks.push({ type: "note", text: tidy(found[1]) });
      continue;
    }
    if (/^\*\*[^*]+\*\*:?$/.test(trimmed) && trimmed.length < 90) { // a line that is only bold works as a small heading
      end();
      blocks.push({ type: "h", level: 3, text: noMarks(trimmed).replace(/:$/, "") });
      continue;
    }
    if (paragraph) paragraph.text += " " + trimmed;
    else { paragraph = { type: "p", text: trimmed }; blocks.push(paragraph); }
  }
  if (!title) {
    const first = blocks.find((block) => block.type === "h") || blocks.find((block) => block.type === "p");
    if (first) { title = noMarks(first.text).slice(0, 90); if (first.type === "h") blocks.splice(blocks.indexOf(first), 1); }
  }
  return { title: title || "KOVA", blocks };
}

export function fileName(title, kind) {
  const name = noMarks(title).normalize("NFC").replace(/[^\p{L}\p{N} _-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60).trim() || "KOVA";
  return `${name}.${kind}`;
}

// ---------------------------------------------------------------- helpers that load once

const loaded = {};
function script(path, ready) {
  loaded[path] ||= new Promise((done, fail) => {
    if (ready()) return done(ready());
    const tag = document.createElement("script");
    tag.src = new URL(path, import.meta.url).href;
    tag.onload = () => (ready() ? done(ready()) : fail(new Error("KOVA couldn't start its file maker")));
    tag.onerror = () => { delete loaded[path]; fail(new Error("KOVA needs the internet once to get its file maker")); };
    document.head.appendChild(tag);
  });
  return loaded[path];
}
const zipMaker = () => script("./lib/jszip.min.js", () => window.JSZip);
const slideMaker = async () => { await zipMaker(); return script("./lib/pptxgen.min.js", () => window.PptxGenJS); };
const pdfMaker = () => script("./lib/jspdf.umd.min.js", () => window.jspdf && window.jspdf.jsPDF);

// Makes the file: { blob, name, summary: { slides | pages | sheets, rows } }
// libraries is only for tests (outside a browser): { JSZip, PptxGenJS, jsPDF }
export async function make(kind, raw, libraries = null) {
  const doc = parse(raw);
  if (!doc.blocks.length && !(doc.title && doc.title !== "KOVA")) throw new Error("the brain didn't write anything for the file");
  const libs = libraries || {};
  let made;
  if (kind === "docx") made = await word(doc, libs.JSZip || (await zipMaker()));
  else if (kind === "pptx") made = await slides(doc, libs.PptxGenJS || (await slideMaker()));
  else if (kind === "xlsx") made = await sheet(doc, libs.JSZip || (await zipMaker()));
  else if (kind === "pdf") made = pdf(doc, libs.jsPDF || (await pdfMaker()));
  else throw new Error(`KOVA can't make ${kind} files`);
  return { ...made, name: fileName(doc.title, kind), title: doc.title };
}

const xml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");

// ---------------------------------------------------------------- Word

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function wordRuns(text, extra = "") {
  return runs(text).map((run) => `<w:r><w:rPr>${extra}${run.bold ? "<w:b/>" : ""}${run.italic ? "<w:i/>" : ""}</w:rPr><w:t xml:space="preserve">${xml(run.text)}</w:t></w:r>`).join("");
}

async function word(doc, JSZip) {
  const body = [];
  const lists = []; // each numbered list starts again at 1
  body.push(`<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>${wordRuns(doc.title)}</w:p>`);
  let words = 0;
  for (const block of doc.blocks) {
    if (block.type === "h") {
      body.push(`<w:p><w:pPr><w:pStyle w:val="Heading${block.level}"/></w:pPr>${wordRuns(block.text)}</w:p>`);
    } else if (block.type === "p") {
      words += block.text.split(/\s+/).length;
      body.push(`<w:p>${wordRuns(block.text)}</w:p>`);
    } else if (block.type === "note") {
      body.push(`<w:p><w:pPr><w:pStyle w:val="Quote"/></w:pPr>${wordRuns(block.text)}</w:p>`);
    } else if (block.type === "ul" || block.type === "ol") {
      let id = 1;
      if (block.type === "ol") { lists.push(lists.length + 2); id = lists[lists.length - 1]; }
      for (const item of block.items) {
        words += item.text.split(/\s+/).length;
        body.push(`<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${item.deep ? 1 : 0}"/><w:numId w:val="${id}"/></w:numPr><w:spacing w:after="80"/></w:pPr>${wordRuns(item.text)}</w:p>`);
      }
    } else if (block.type === "table") {
      const columns = block.rows[0].length;
      const width = Math.floor(9360 / columns);
      const rows = block.rows.map((row, index) => `<w:tr>${index === 0 ? '<w:trPr><w:tblHeader/></w:trPr>' : ""}${row.map((cell) =>
        `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${index === 0 ? `<w:shd w:val="clear" w:color="auto" w:fill="${VIOLET}"/>` : index % 2 === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="F3F1FD"/>' : ""}</w:tcPr>` +
        `<w:p><w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr>${wordRuns(cell, index === 0 ? '<w:color w:val="FFFFFF"/><w:b/>' : "")}</w:p></w:tc>`).join("")}</w:tr>`).join("");
      body.push(`<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((side) =>
        `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="D5D1EC"/>`).join("")}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
        `<w:tblGrid>${Array(columns).fill(`<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>${rows}</w:tbl><w:p/>`);
    }
  }
  const footer = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:color w:val="8A86A8"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="8A86A8"/><w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:color w:val="8A86A8"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="8A86A8"/><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:color w:val="8A86A8"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body.join("")}` +
    `<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1300" w:right="1440" w:bottom="1300" w:left="1440" w:header="708" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const font = '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/>';
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}>
<w:docDefaults><w:rPrDefault><w:rPr>${font}<w:color w:val="222033"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="18" w:space="8" w:color="${VIOLET}"/></w:pBdr><w:spacing w:after="320"/></w:pPr><w:rPr><w:b/><w:color w:val="${DARK}"/><w:sz w:val="52"/><w:szCs w:val="52"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="${VIOLET}"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="${BLUE}"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:color w:val="${DARK}"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="${GLOW}"/></w:pBdr><w:ind w:left="360"/></w:pPr><w:rPr><w:i/><w:color w:val="4A4766"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:left="720"/></w:pPr></w:style>
</w:styles>`;
  const level = (number, kind, text, indent) => `<w:lvl w:ilvl="${number}"><w:start w:val="1"/><w:numFmt w:val="${kind}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${indent}" w:hanging="360"/></w:pPr>${kind === "bullet" ? `<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:color w:val="${VIOLET}"/></w:rPr>` : `<w:rPr><w:b/><w:color w:val="${VIOLET}"/></w:rPr>`}</w:lvl>`;
  const numbering = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${W}>` +
    `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${level(0, "bullet", "•", 720)}${level(1, "bullet", "–", 1440)}</w:abstractNum>` +
    `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${level(0, "decimal", "%1.", 720)}${level(1, "lowerLetter", "%2.", 1440)}</w:abstractNum>` +
    `<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>` +
    lists.map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join("") +
    `</w:numbering>`;
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNumbering" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`);
  zip.file("word/document.xml", document);
  zip.file("word/styles.xml", styles);
  zip.file("word/numbering.xml", numbering);
  zip.file("word/footer1.xml", footer);
  zip.file("docProps/core.xml", core(doc.title));
  zip.file("docProps/app.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>KOVA</Application></Properties>`);
  const blob = await zip.generateAsync({ type: "blob", mimeType: KINDS.docx.mime, compression: "DEFLATE" });
  return { blob, summary: { pages: Math.max(1, Math.round(words / 420 + doc.blocks.filter((block) => block.type === "table").length * 0.3)) } };
}

function core(title) {
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>KOVA</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
}

// ---------------------------------------------------------------- PowerPoint

// The slides from the blocks: { title, subtitle, slides: [{ title, points: [{ text, deep }], text, table, notes }] }
function deckOf(doc) {
  const deck = { title: doc.title, subtitle: "", slides: [] };
  let slide = null;
  for (const block of doc.blocks) {
    if (block.type === "h" && block.level <= 2) { slide = { title: block.text, points: [], text: [], table: null, notes: "" }; deck.slides.push(slide); continue; }
    if (!slide) {
      if (block.type === "p" && !deck.subtitle) { deck.subtitle = noMarks(block.text); continue; }
      if (block.type === "note") continue;
      slide = { title: deck.title, points: [], text: [], table: null, notes: "" };
      deck.slides.push(slide);
    }
    if (block.type === "ul" || block.type === "ol") slide.points.push(...block.items);
    else if (block.type === "h") slide.points.push({ text: `**${block.text}**`, deep: false });
    else if (block.type === "p") slide.text.push(block.text);
    else if (block.type === "note") slide.notes += (slide.notes ? " " : "") + block.text;
    else if (block.type === "table" && !slide.table) slide.table = block.rows;
  }
  // A slide with too many points goes on two slides
  const split = [];
  for (const each of deck.slides) {
    if (each.points.length <= 7) { split.push(each); continue; }
    for (let at = 0; at < each.points.length; at += 6) {
      split.push({ ...each, title: at ? `${each.title} (2)` : each.title, points: each.points.slice(at, at + 6), text: at ? [] : each.text, table: at ? null : each.table });
    }
  }
  deck.slides = split;
  return deck;
}

const slideRuns = (text, base) => {
  const pieces = runs(text);
  return pieces.length ? pieces.map((run) => ({ text: run.text, options: { ...base, bold: base.bold || !!run.bold, italic: !!run.italic } })) : [{ text: " ", options: base }];
};

async function slides(doc, PptxGenJS) {
  const deck = deckOf(doc);
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 inches
  pptx.title = deck.title;
  pptx.company = "KOVA";
  pptx.author = "KOVA";
  const font = "Calibri";
  pptx.defineSlideMaster({
    title: "KOVA",
    background: { color: INK },
    objects: [
      { rect: { x: 0, y: 7.38, w: 13.333, h: 0.12, fill: { color: VIOLET } } },
      { rect: { x: 9.2, y: 7.38, w: 4.133, h: 0.12, fill: { color: BLUE } } },
    ],
    slideNumber: { x: 12.35, y: 6.86, w: 0.7, h: 0.35, color: QUIET, fontFace: font, fontSize: 11, align: "right" },
  });
  // The cover, with KOVA's glowing orb
  const cover = pptx.addSlide({ masterName: "KOVA" });
  cover.addShape(pptx.ShapeType.ellipse, { x: 8.55, y: 1.05, w: 5.4, h: 5.4, fill: { color: VIOLET, transparency: 82 }, line: { color: VIOLET, transparency: 100 } });
  cover.addShape(pptx.ShapeType.ellipse, { x: 9.15, y: 1.65, w: 4.2, h: 4.2, fill: { color: BLUE, transparency: 62 }, line: { color: BLUE, transparency: 100 } });
  cover.addShape(pptx.ShapeType.ellipse, { x: 9.75, y: 2.25, w: 3.0, h: 3.0, fill: { color: GLOW, transparency: 38 }, line: { color: GLOW, transparency: 100 } });
  cover.addShape(pptx.ShapeType.ellipse, { x: 10.55, y: 2.65, w: 1.1, h: 1.1, fill: { color: "FFFFFF", transparency: 70 }, line: { color: "FFFFFF", transparency: 100 } });
  cover.addShape(pptx.ShapeType.rect, { x: 0.8, y: 1.95, w: 1.1, h: 0.08, fill: { color: PINK }, line: { color: PINK, transparency: 100 } });
  cover.addText(slideRuns(deck.title, { color: TEXT, bold: true }), { x: 0.75, y: 2.15, w: 7.9, h: 2.0, fontFace: font, fontSize: deck.title.length > 70 ? 30 : deck.title.length > 40 ? 36 : 44, valign: "top" });
  if (deck.subtitle) cover.addText(deck.subtitle, { x: 0.78, y: 4.3, w: 7.6, h: 1.2, fontFace: font, fontSize: deck.subtitle.length > 90 ? 18 : 22, color: QUIET, valign: "top" });
  for (const each of deck.slides) {
    const slide = pptx.addSlide({ masterName: "KOVA" });
    slide.addText(slideRuns(each.title, { color: TEXT, bold: true }), { x: 0.7, y: 0.4, w: 11.9, h: 1.0, fontFace: font, fontSize: each.title.length > 60 ? 22 : each.title.length > 40 ? 27 : 32, valign: "middle" });
    slide.addShape(pptx.ShapeType.rect, { x: 0.72, y: 1.4, w: 1.0, h: 0.07, fill: { color: GLOW }, line: { color: GLOW, transparency: 100 } });
    let top = 1.75;
    const room = 6.75 - top;
    if (each.table) {
      const rows = each.table.slice(0, 9).map((row, index) => row.map((cell) => ({ text: cell, options: index === 0
        ? { bold: true, color: "FFFFFF", fill: { color: VIOLET } } : { color: TEXT, fill: { color: index % 2 ? BOX : "120F22" } } })));
      const height = Math.min(room, 0.5 * rows.length);
      slide.addTable(rows, { x: 0.75, y: top, w: 11.8, fontFace: font, fontSize: rows.length > 6 ? 14 : 18, border: { type: "solid", pt: 0.75, color: EDGE }, valign: "middle", rowH: height / rows.length });
      top += height + 0.25;
    }
    const lines = [];
    // Every piece of a line gets the line's options (PowerPoint reads them from each piece)
    const line = (pieces, options) => pieces.map((run, index) => ({ ...run, options: { ...run.options, ...options, breakLine: index === pieces.length - 1 } }));
    for (const text of each.text) lines.push(...line(slideRuns(text, { color: TEXT }), { paraSpaceAfter: 14 }));
    for (const point of each.points) { // one piece per point: PowerPoint keeps the bullet only that way
      lines.push({ text: noMarks(point.text), options: { color: point.deep ? QUIET : TEXT, breakLine: true, paraSpaceAfter: 12,
        bullet: { characterCode: point.deep ? "2013" : "25CF", indent: point.deep ? 26 : 24 }, indentLevel: point.deep ? 1 : 0 } });
    }
    if (lines.length && 6.75 - top > 0.6) {
      const count = each.points.length + each.text.length;
      const letters = [...each.points.map((point) => point.text), ...each.text].join(" ").length;
      const size = each.table ? 16 : count > 6 || letters > 560 ? 18 : count > 4 || letters > 360 ? 22 : 26;
      slide.addText(lines, { x: 0.85, y: top, w: 11.6, h: 6.75 - top, fontFace: font, fontSize: size, color: TEXT, valign: "top" });
    }
    if (each.notes) slide.addNotes(noMarks(each.notes));
  }
  const blob = await pptx.write({ outputType: "blob", compression: true });
  return { blob: blob.type ? blob : new Blob([blob], { type: KINDS.pptx.mime }), summary: { slides: deck.slides.length + 1 } };
}

// ---------------------------------------------------------------- Excel

const NUMBER = /^[-+]?\(?\s*[$€£¥]?\s*[-+]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?\s*\)?\s*(%|[$€£¥])?$/;
function cellValue(raw) {
  const text = String(raw).trim();
  if (/^=[A-Z(]/i.test(text)) return { formula: text.slice(1) };
  if (/^0\d/.test(text) || !NUMBER.test(text) || !/\d/.test(text)) return { text }; // 0624 or a phone number stays as it is
  let number = parseFloat(text.replace(/[^\d.]/g, ""));
  if (Number.isNaN(number)) return { text };
  if (/^\(.*\)$/.test(text) || /^[-(]|^[$€£¥]\s*-/.test(text.replace(/\s/g, ""))) number = -number;
  if (/%$/.test(text)) return { number: number / 100, style: 3 };
  if (/[$€£¥]/.test(text)) return { number, style: 4 };
  return { number, style: /\.\d/.test(text) ? 5 : 2 };
}
const columnName = (index) => { let name = ""; for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name; return name; };

function sheetsOf(doc) {
  const sheets = [];
  let name = "";
  for (const block of doc.blocks) {
    if (block.type === "h") name = block.text;
    else if (block.type === "table") { sheets.push({ name: name || doc.title, rows: block.rows }); name = ""; }
  }
  if (!sheets.length) { // no table: the points become one column
    const rows = [[doc.title]];
    for (const block of doc.blocks) {
      if (block.type === "ul" || block.type === "ol") rows.push(...block.items.map((item) => [noMarks(item.text)]));
      else if (block.type === "p" || block.type === "h") rows.push([noMarks(block.text)]);
    }
    sheets.push({ name: doc.title, rows });
  }
  const used = new Set();
  for (const sheet of sheets) { // Excel's rules for sheet names: 31 letters, no : \ / ? * [ ], all different
    let clean = noMarks(sheet.name).replace(/[:\\/?*[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Sheet";
    for (let n = 2; used.has(clean.toLowerCase()); n += 1) clean = `${clean.slice(0, 27)} (${n})`;
    used.add(clean.toLowerCase());
    sheet.name = clean;
  }
  return sheets;
}

async function sheet(doc, JSZip) {
  const sheets = sheetsOf(doc);
  const zip = new JSZip();
  let rowsInAll = 0;
  sheets.forEach((each, index) => {
    const widths = [];
    const numbers = []; // the number style of each column, for its formulas
    const rows = each.rows.map((row, r) => `<row r="${r + 1}">${row.map((raw, c) => {
      const where = `${columnName(c)}${r + 1}`;
      const value = r === 0 ? { text: String(raw) } : cellValue(raw);
      widths[c] = Math.max(widths[c] || 8, Math.min(60, String(raw).length + 2));
      const style = r === 0 ? 1 : value.style || 0;
      if (value.number !== undefined) numbers[c] = value.style;
      if (value.formula) { // a formula looks like the numbers it uses
        const used = value.formula.toUpperCase().match(/\b([A-Z]{1,2})\d+/);
        const from = used ? used[1].split("").reduce((n, letter) => n * 26 + letter.charCodeAt(0) - 64, 0) - 1 : -1;
        return `<c r="${where}" s="${numbers[c] || numbers[from] || 5}"><f>${xml(value.formula)}</f></c>`;
      }
      if (value.number !== undefined) return `<c r="${where}" s="${style}"><v>${value.number}</v></c>`;
      if (!value.text) return `<c r="${where}" s="${style}"/>`;
      return `<c r="${where}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value.text)}</t></is></c>`;
    }).join("")}</row>`).join("");
    rowsInAll += Math.max(0, each.rows.length - 1);
    const last = `${columnName(Math.max(0, widths.length - 1))}${each.rows.length}`;
    zip.file(`xl/worksheets/sheet${index + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheetViews><sheetView workbookViewId="0"${index === 0 ? ' tabSelected="1"' : ""}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>` +
      `<cols>${widths.map((width, c) => `<col min="${c + 1}" max="${c + 1}" width="${width}" customWidth="1"/>`).join("")}</cols><sheetData>${rows}</sheetData>` +
      (each.rows.length > 1 && widths.length ? `<autoFilter ref="A1:${last}"/>` : "") + `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`);
  });
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts>` +
    `<fonts count="2"><font><sz val="11"/><color rgb="FF222033"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font></fonts>` +
    `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${VIOLET}"/><bgColor indexed="64"/></patternFill></fill></fills>` +
    `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD5D1EC"/></left><right style="thin"><color rgb="FFD5D1EC"/></right><top style="thin"><color rgb="FFD5D1EC"/></top><bottom style="thin"><color rgb="FFD5D1EC"/></bottom><diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>` +
    `<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>` +
    `<xf numFmtId="9" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>` +
    `<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>` +
    `<xf numFmtId="4" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/></cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
  zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${sheets.map((each, index) => `<sheet name="${xml(each.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("")}<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", styles);
  zip.file("docProps/core.xml", core(doc.title));
  const blob = await zip.generateAsync({ type: "blob", mimeType: KINDS.xlsx.mime, compression: "DEFLATE" });
  return { blob, summary: { sheets: sheets.length, rows: rowsInAll } };
}

// ---------------------------------------------------------------- PDF

// The PDF's built-in fonts only have Western letters (all of Spanish and English): other signs, like emoji, are left out
const SAFE = /[^\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g;
const pdfText = (text) => noMarks(text).replace(/\u2192/g, "->").replace(/[\u2010-\u2012]/g, "-").replace(SAFE, "").replace(/\s+/g, " ").trim();
const rgb = (hex) => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];

function pdf(doc, jsPDF) {
  const page = new jsPDF({ unit: "pt", format: "letter" });
  const width = page.internal.pageSize.getWidth(), height = page.internal.pageSize.getHeight();
  const left = 62, right = width - 62, bottom = height - 62;
  let y = 70;
  const room = (needed) => { if (y + needed > bottom) { page.addPage(); y = 64; } };
  const write = (text, { size = 11, bold = false, color = "222033", indent = 0, after = 8, line = 1.42 } = {}) => {
    page.setFont("helvetica", bold ? "bold" : "normal");
    page.setFontSize(size);
    page.setTextColor(...rgb(color));
    const lines = page.splitTextToSize(pdfText(text), right - left - indent);
    for (const each of lines) { room(size * line); page.text(each, left + indent, y + size); y += size * line; }
    y += after;
    return lines.length;
  };
  // The title, with KOVA's colors
  page.setFillColor(...rgb(VIOLET)); page.rect(0, 0, width, 8, "F");
  page.setFillColor(...rgb(BLUE)); page.rect(width * 0.69, 0, width * 0.31, 8, "F");
  write(doc.title, { size: 24, bold: true, color: DARK, after: 4, line: 1.25 });
  page.setDrawColor(...rgb(VIOLET)); page.setLineWidth(2.2); page.line(left, y + 2, left + 70, y + 2);
  y += 22;
  for (const block of doc.blocks) {
    if (block.type === "h") {
      const size = block.level === 1 ? 16 : block.level === 2 ? 13.5 : 12;
      room(size * 3);
      y += block.level === 1 ? 10 : 6;
      write(block.text, { size, bold: true, color: block.level === 1 ? VIOLET : block.level === 2 ? BLUE : DARK, after: 4, line: 1.3 });
    } else if (block.type === "p") {
      write(block.text);
    } else if (block.type === "note") {
      const top = y;
      write(block.text, { color: "4A4766", indent: 14 });
      page.setDrawColor(...rgb(GLOW)); page.setLineWidth(2.5); page.line(left + 2, Math.max(top, 64), left + 2, y - 8);
    } else if (block.type === "ul" || block.type === "ol") {
      block.items.forEach((item, index) => {
        const indent = item.deep ? 34 : 18;
        page.setFont("helvetica", "bold"); page.setFontSize(11); page.setTextColor(...rgb(VIOLET));
        room(16);
        page.text(block.type === "ol" ? `${index + 1}.` : item.deep ? "–" : "•", left + indent - 14, y + 11);
        write(item.text, { indent, after: 3 });
      });
      y += 5;
    } else if (block.type === "table") {
      const columns = block.rows[0].length;
      const cell = (right - left) / columns;
      page.setFontSize(9.5);
      for (const [index, row] of block.rows.entries()) {
        page.setFont("helvetica", index === 0 ? "bold" : "normal");
        const parts = row.map((text) => page.splitTextToSize(pdfText(text), cell - 10));
        const tall = Math.max(...parts.map((lines) => lines.length)) * 12 + 8;
        room(tall);
        if (index === 0) { page.setFillColor(...rgb(VIOLET)); page.rect(left, y, right - left, tall, "F"); }
        else if (index % 2 === 0) { page.setFillColor(243, 241, 253); page.rect(left, y, right - left, tall, "F"); }
        page.setDrawColor(213, 209, 236); page.setLineWidth(0.6); page.rect(left, y, right - left, tall);
        parts.forEach((lines, c) => {
          if (c) page.line(left + c * cell, y, left + c * cell, y + tall);
          page.setTextColor(...(index === 0 ? [255, 255, 255] : rgb("222033")));
          lines.forEach((text, n) => page.text(text, left + c * cell + 5, y + 14 + n * 12));
        });
        y += tall;
      }
      y += 14;
    }
  }
  const pages = page.getNumberOfPages();
  for (let n = 1; n <= pages; n += 1) {
    page.setPage(n);
    page.setFont("helvetica", "normal"); page.setFontSize(9); page.setTextColor(138, 134, 168);
    page.text(`${n} / ${pages}`, width / 2, height - 30, { align: "center" });
  }
  page.setProperties({ title: pdfText(doc.title), creator: "KOVA" });
  return { blob: page.output("blob"), summary: { pages } };
}

// ---------------------------------------------------------------- what KOVA says about the file

export function describe(kind, summary, es) {
  const s = summary || {};
  if (kind === "pptx") return es ? `${s.slides} diapositivas` : `${s.slides} slides`;
  if (kind === "xlsx") return es ? `${s.sheets === 1 ? "1 hoja" : `${s.sheets} hojas`}, ${s.rows} filas` : `${s.sheets === 1 ? "1 sheet" : `${s.sheets} sheets`}, ${s.rows} rows`;
  const pages = s.pages || 1;
  return es ? (pages === 1 ? "1 página" : `${pages} páginas`) : (pages === 1 ? "1 page" : `${pages} pages`);
}

export function said(kind, title, summary, es) {
  const what = KINDS[kind];
  const size = describe(kind, summary, es);
  return es
    ? `Listo: hice ${kind === "pdf" ? "el PDF" : kind === "pptx" ? "la presentación" : kind === "xlsx" ? "la hoja de Excel" : "el documento de Word"} **${title}** (${size}). Tócalo para abrirlo, o compártelo por WhatsApp, correo o donde quieras. ¿Quieres que cambie algo?`
    : `Done: I made the ${what.name}${kind === "pdf" ? "" : ` ${what.en}`} **${title}** (${size}). Tap it to open it, or share it on WhatsApp, email or anywhere. Want me to change anything?`;
}
