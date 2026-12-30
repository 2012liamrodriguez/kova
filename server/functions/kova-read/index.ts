// KOVA reads a web page for you, on Supabase's servers. A phone can't read most websites by itself
// (browsers block it), so the app sends the link here, and this opens the page and gives back its words.
// Only for people who signed in. Each page counts as one call of the Online brain's daily count,
// so nobody can use it without limit. Nothing is kept: not the link, not the page.
// It needs no secrets of its own.
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const ADMIN = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });

const MOST_BYTES = 2_500_000; // pages bigger than this are read only to here
const MOST_LETTERS = 24_000; // the words that go back to the phone
const SECONDS = 12;
const HOPS = 5; // redirects

// ---------------------------------------------------------------- only public websites

function privateAddress(host: string) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".home.arpa") || !h.includes(".") && !h.includes(":")) return true;
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
  }
  if (h.includes(":")) { // IPv6
    return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || /^::ffff:/.test(h) || /^64:ff9b:/.test(h);
  }
  if (/^\d+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) return true; // numbers written another way
  return false;
}

async function safeUrl(raw: unknown): Promise<URL | null> {
  if (typeof raw !== "string" || raw.length > 2000) return null;
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`); } catch { return null; }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
  if (url.port && !["80", "443"].includes(url.port)) return null;
  if (privateAddress(url.hostname)) return null;
  try { // where the name really goes, when the server can look it up
    const found = [
      ...(await Deno.resolveDns(url.hostname, "A").catch(() => [] as string[])),
      ...(await Deno.resolveDns(url.hostname, "AAAA").catch(() => [] as string[])),
    ];
    if (found.some((address) => privateAddress(address))) return null;
  } catch { /* this server can't look names up: the checks above stay */ }
  url.hash = "";
  return url;
}

// ---------------------------------------------------------------- reading the page

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", laquo: "«", raquo: "»",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", euro: "€",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü", Aacute: "Á", Eacute: "É", Iacute: "Í",
  Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", Uuml: "Ü", iexcl: "¡", iquest: "¿", ccedil: "ç", agrave: "à", egrave: "è", ograve: "ò", deg: "°",
};
export const unescape = (text: string) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
  if (code[0] === "#") {
    const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
  }
  return NAMED[code] ?? all;
});

const meta = (html: string, name: string) => {
  const tag = html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*>`, "i"))?.[0];
  return tag ? unescape(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "").trim() : "";
};

// The words of a page, without menus, scripts and ads
export function wordsOf(html: string) {
  const title = meta(html, "og:title") || unescape(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const about = meta(html, "description") || meta(html, "og:description");
  let body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|object|canvas|select|button|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|footer|aside|form|dialog)\b[\s\S]*?<\/\1>/gi, " ");
  // The main part of the page, when it says which one it is
  const main = body.match(/<article\b[\s\S]*<\/article>/i)?.[0] ?? body.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? body.match(/<div[^>]+(?:id|class)=["'][^"']*\b(content|article|post|entry|story)\b[^"']*["'][\s\S]*/i)?.[0];
  if (main && toText(main).length > 600) body = main;
  else body = body.replace(/<header\b[\s\S]*?<\/header>/gi, " ");
  return { title: title.slice(0, 300), about: about.slice(0, 500), text: toText(body) };
}

function toText(html: string) {
  return unescape(html
    .replace(/<(h[1-6])\b[^>]*>/gi, "\n\n## ")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<(br|hr)\b[^>]*>/gi, "\n")
    .replace(/<\/(p|div|section|article|h[1-6]|li|ul|ol|tr|table|blockquote|pre|figure|figcaption|dd|dt)>/gi, "\n")
    .replace(/<(td|th)\b[^>]*>/gi, " | ")
    .replace(/<\/?(a|b|i|em|strong|span|small|sup|sub|u|mark|abbr|cite|code|time|font|q|s)\b[^>]*>/gi, "") // words inside a line stay together
    .replace(/<[^>]+>/g, " "))
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n(## |- )?\n+/g, "\n\n")
    .replace(/^(## |- )\s*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\n\n(?=- )/g, "\n")
    .trim();
}

async function readBody(reply: Response) {
  const reader = reply.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    parts.push(value);
    size += value.length;
    if (size >= MOST_BYTES) { reader.cancel().catch(() => {}); break; }
  }
  const all = new Uint8Array(Math.min(size, MOST_BYTES));
  let at = 0;
  for (const part of parts) { all.set(part.subarray(0, all.length - at), at); at += part.length; if (at >= all.length) break; }
  return all;
}

function decode(bytes: Uint8Array, type: string) {
  let charset = type.match(/charset=([\w-]+)/i)?.[1];
  if (!charset) {
    const start = new TextDecoder("latin1").decode(bytes.subarray(0, 4000));
    charset = start.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  }
  try { return new TextDecoder(charset || "utf-8").decode(bytes); } catch { return new TextDecoder("utf-8").decode(bytes); }
}

export async function readPage(start: URL) {
  let url = start;
  for (let hop = 0; hop <= HOPS; hop++) {
    let reply: Response;
    try {
      reply = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(SECONDS * 1000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36 KOVA/1.0",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
          "Accept-Language": "es,en;q=0.8",
        },
      });
    } catch (error) {
      return { problem: /timed? ?out|abort/i.test(String(error)) ? "slow" : "unreachable" };
    }
    if ([301, 302, 303, 307, 308].includes(reply.status)) {
      const next = reply.headers.get("Location");
      reply.body?.cancel().catch(() => {});
      const safe = next ? await safeUrl(new URL(next, url).href) : null;
      if (!safe) return { problem: "blocked" };
      url = safe;
      continue;
    }
    if (reply.status === 401 || reply.status === 403) { reply.body?.cancel().catch(() => {}); return { problem: "closed", status: reply.status }; }
    if (!reply.ok) { reply.body?.cancel().catch(() => {}); return { problem: "missing", status: reply.status }; }
    const type = (reply.headers.get("Content-Type") ?? "").toLowerCase();
    if (/pdf/.test(type)) { reply.body?.cancel().catch(() => {}); return { problem: "pdf", url: url.href }; }
    if (type && !/text\/html|xhtml|text\/plain|application\/(json|xml)|text\/xml/.test(type)) { reply.body?.cancel().catch(() => {}); return { problem: "not-a-page", type }; }
    const page = decode(await readBody(reply), type);
    const words = /text\/plain|json/.test(type) ? { title: "", about: "", text: page.trim() } : wordsOf(page);
    const text = words.text.slice(0, MOST_LETTERS);
    if (text.length < 150 && !words.about) return { problem: "empty", url: url.href, title: words.title };
    return { url: url.href, site: url.hostname.replace(/^www\./, ""), title: words.title, about: words.about, text, cut: words.text.length > MOST_LETTERS };
  }
  return { problem: "blocked" };
}

// ---------------------------------------------------------------- the server

Deno.serve(async (request) => {
  try {
    if (request.method === "OPTIONS") return new Response("ok", { headers: HEADERS });
    if (request.method !== "POST") return answer({ error: "Use POST" }, 405);
    const asPerson = createClient(SUPABASE, ANON, { global: { headers: { Authorization: request.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await asPerson.auth.getUser();
    if (!user) return answer({ error: "Sign in first" }, 401);
    const asked = await request.json().catch(() => ({}));
    const url = await safeUrl(asked.url);
    if (!url) return answer({ problem: "blocked" });
    const admin = createClient(SUPABASE, ADMIN);
    const { data: counted, error } = await admin.rpc("use_cloud", { person: user.id, answer: false });
    if (error) return answer({ error: error.message }, 500);
    if (!counted.allowed) return answer({ problem: "limit" });
    return answer(await readPage(url));
  } catch (error) {
    return answer({ error: String(error instanceof Error ? error.message : error) }, 500);
  }
});
