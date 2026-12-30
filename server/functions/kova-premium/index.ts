// KOVA Premium, on Supabase's servers. The app calls it to:
//   checkout -> the Polar page where people pay for Premium
//   refresh  -> asks Polar if this person has Premium, and writes it down
//   manage   -> Polar's page to cancel or change the payment card
//   delete   -> erases this person's account
//   draw     -> makes a picture with Cloudflare's free picture maker (FLUX.1 schnell)
//   chat     -> the Online brain: answers with a model on Cloudflare (gpt-oss-20b, or Gemma 4), for phones that can't run KOVA's brain inside
// Secrets it needs (Supabase > Edge Functions > Secrets):
//   POLAR_ACCESS_TOKEN  an Organization Access Token from Polar (Settings > Developers)
//   POLAR_PRODUCT_ID    the ID of the "KOVA Premium" product in Polar
//   POLAR_SERVER        "sandbox" while testing, "production" when it's real
//   CLOUDFLARE_ACCOUNT_ID  your Cloudflare account ID (for pictures)
//   CLOUDFLARE_API_TOKEN   a Cloudflare API token with "Workers AI" permission (for pictures and the Online brain)
//   KOVA_ANSWER_MODELS     optional: Cloudflare models for the answers you see, best first, separated by commas
//   KOVA_BRAIN_MODELS      optional: Cloudflare models for KOVA's short hidden jobs (choosing, memory, pictures), best first
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const ADMIN = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TOKEN = Deno.env.get("POLAR_ACCESS_TOKEN") ?? "";
const PRODUCT = Deno.env.get("POLAR_PRODUCT_ID") ?? "";
const POLAR = Deno.env.get("POLAR_API") ?? // only for tests
  (Deno.env.get("POLAR_SERVER") === "production" ? "https://api.polar.sh" : "https://sandbox-api.polar.sh");

const CLOUDFLARE_ACCOUNT = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") ?? "";
const CLOUDFLARE_TOKEN = Deno.env.get("CLOUDFLARE_API_TOKEN") ?? "";
const CLOUDFLARE = Deno.env.get("CLOUDFLARE_API") ?? "https://api.cloudflare.com/client/v4"; // another address only for tests

const list = (names: string) => names.split(",").map((name) => name.trim()).filter(Boolean);
// The Online brain, best first. When one fails or Cloudflare retires it, KOVA goes on with the next one by itself.
// The answers you see: gpt-oss-20b writes about twice as fast as Gemma 4 on Cloudflare, and also thinks faster in "Think more".
const ANSWER_BRAINS = list(Deno.env.get("KOVA_ANSWER_MODELS") ?? "@cf/openai/gpt-oss-20b,@cf/google/gemma-4-26b-a4b-it,@cf/zai-org/glm-4.7-flash");
// Short hidden jobs (choosing how to answer, memory, picture descriptions): Gemma 4 answers them at once, without reasoning first.
// Gemma 4 (26B, 4B active) is cheap and very good in Spanish.
const QUICK_BRAINS = list(Deno.env.get("KOVA_BRAIN_MODELS") ?? "@cf/google/gemma-4-26b-a4b-it,@cf/zai-org/glm-4.7-flash,@cf/openai/gpt-oss-20b");
// These brains always reason a little before answering; reasoning_effort says how much. Their reasoning counts in max_tokens, so they get more room.
const REASONS = /gpt-oss/i;
// "Think more" gets this long to think. After that, KOVA answers with what it has thought so far, so it never thinks forever.
const THINK_LIMIT = Number(Deno.env.get("KOVA_THINK_LIMIT_MS") ?? 20_000);
// The phone can't draw tables, so the brain is asked not to write them
const STYLE = "\n(Format: short paragraphs, simple lists and **bold**. Never use tables.)";
const GONE = /deprecat|not found|no such model|unknown model|5028|5007|invalid model/i;
// Cloudflare's free part for today is used up (3036, and 4006 in older answers): only then is it "full for today"
const DAILY = /3036|4006|neurons|daily free allocation/i;
// Too many at once (971 throttling, 3040 no free capacity, or any other 429): it works again in a moment
const BUSY = /971|3040|throttl|capacity|too many|rate.?limit/i;
const isDaily = (status: number, said: string) => DAILY.test(said);
const isBusy = (status: number, said: string) => !DAILY.test(said) && (status === 429 || BUSY.test(said));
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });

async function polar(path: string, body?: unknown) {
  const reply = await fetch(POLAR + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await reply.json().catch(() => ({}));
  return { ok: reply.ok, status: reply.status, data };
}

// The picture makers, best first. FLUX.1 schnell is fast and nearly free; Lucid Origin is the backup when FLUX fails.
const PICTURE_MAKERS = [
  { model: "@cf/black-forest-labs/flux-1-schnell", ask: (prompt: string, seed: number) => ({ prompt, steps: 4, seed }) },
  { model: "@cf/leonardo/lucid-origin", ask: (prompt: string, seed: number) => ({ prompt, seed, width: 768, height: 768, num_steps: 12 }) },
];

// The picture in an answer: base64 in JSON (result.image), or the picture's own bytes
async function pictureOf(reply: Response) {
  const type = reply.headers.get("Content-Type") ?? "";
  if (type.startsWith("image/")) {
    const bytes = new Uint8Array(await reply.arrayBuffer());
    let text = "";
    for (let at = 0; at < bytes.length; at += 32768) text += String.fromCharCode(...bytes.subarray(at, at + 32768));
    return { image: bytes.length > 100 ? btoa(text) : "", said: "" };
  }
  const data = await reply.json().catch(() => ({}));
  const image = data?.result?.image ?? data?.image;
  return { image: typeof image === "string" && image.length > 100 ? image : "", said: JSON.stringify(data?.errors ?? data).slice(0, 300) };
}

// One picture from a description in English. Gives back the picture as base64.
// When Cloudflare is only busy it tries again; when a picture maker fails, the next one tries.
async function makePicture(prompt: string) {
  const seed = Math.floor(Math.random() * 2 ** 31);
  let problem = "";
  for (const maker of PICTURE_MAKERS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await wait(1500);
      const reply = await fetch(`${CLOUDFLARE}/accounts/${CLOUDFLARE_ACCOUNT}/ai/run/${maker.model}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${CLOUDFLARE_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify(maker.ask(prompt, seed)),
      }).catch((error) => new Response(JSON.stringify({ errors: [{ message: String(error) }] }), { status: 599 }));
      const { image, said } = await pictureOf(reply);
      if (reply.ok && image) return { image };
      console.error(`Picture maker ${maker.model} answered ${reply.status} (try ${attempt + 1}): ${said}`);
      if (isDaily(reply.status, said)) return { problem: "full" };
      problem = isBusy(reply.status, said) ? "busy" : `the picture maker answered ${reply.status}: ${said}`;
      if (problem !== "busy") break; // a real problem with this one: the next picture maker tries
    }
  }
  return { problem };
}

// What the app may send to the Online brain: only these, and not too much
function cleanChat(body: Record<string, unknown>) {
  const messages = Array.isArray(body.messages) ? body.messages.slice(-40) : [];
  let letters = 0;
  const kept = [];
  for (const message of messages) {
    const role = message && typeof message === "object" ? (message as { role?: string }).role : "";
    const content = message && typeof message === "object" ? (message as { content?: unknown }).content : "";
    if (!["system", "user", "assistant"].includes(String(role)) || typeof content !== "string") continue;
    letters += content.length;
    kept.push({ role, content });
  }
  if (!kept.length || letters > 60000) return null;
  const number = (value: unknown, low: number, high: number, usual: number) =>
    typeof value === "number" && isFinite(value) ? Math.min(high, Math.max(low, value)) : usual;
  return {
    messages: kept, stream: body.stream === true,
    max_tokens: Math.round(number(body.max_tokens, 1, 1600, 900)),
    temperature: number(body.temperature, 0, 1.5, 0.7), top_p: number(body.top_p, 0.05, 1, 0.8),
    think: body.think === true, // Think more: the brain reasons before answering
  };
}

// ---------------------------------------------------------------- reading the Online brain's answers

// The words of one piece of an answer, whatever shape Cloudflare used. The brain's reasoning is not part of the answer.
// deno-lint-ignore no-explicit-any
function textOf(piece: any): string {
  if (!piece || typeof piece !== "object") return "";
  const choice = Array.isArray(piece.choices) ? piece.choices[0] : null;
  const value = choice?.delta?.content ?? choice?.message?.content ?? choice?.text ?? piece.response ?? piece.result?.response;
  return typeof value === "string" ? value : "";
}

// The brain's reasoning in one piece (it comes apart from the words)
// deno-lint-ignore no-explicit-any
function thoughtsOf(piece: any): string {
  const choice = piece && typeof piece === "object" && Array.isArray(piece.choices) ? piece.choices[0] : null;
  const value = choice?.delta?.reasoning_content ?? choice?.delta?.reasoning ?? choice?.message?.reasoning_content ?? choice?.message?.reasoning;
  return typeof value === "string" ? value : "";
}

// Splits what a brain writes into words and thoughts, piece by piece. Most brains send their reasoning apart.
// gpt-oss can also send it inside the words, between <|channel|> marks: only the "final" part is the answer.
function reader() {
  let raw = "", sent = 0, thought = 0;
  return (piece: unknown, end = false) => {
    const thoughts = thoughtsOf(piece);
    raw += textOf(piece);
    if (!raw.includes("<|")) {
      const open = raw.lastIndexOf("<"); // "<|" may come in the next piece: wait for it
      const ready = !end && open >= 0 && open > raw.length - 2 ? raw.slice(0, open) : raw;
      const words = ready.slice(sent);
      sent = ready.length;
      return { words, thoughts };
    }
    const final = raw.lastIndexOf("<|channel|>final<|message|>");
    const answerText = final >= 0 ? raw.slice(final + 27).replace(/<\|(end|return|call)\|>[\s\S]*$/, "") : "";
    const inner = raw.slice(0, final >= 0 ? final : raw.length)
      .replace(/<\|[a-z_]+\|>(analysis|assistant|commentary)?/g, "").replace(/<\|?[a-z_]*$/, "");
    const words = answerText.length > sent ? answerText.slice(sent) : "";
    sent = Math.max(sent, answerText.length);
    const more = inner.length > thought ? inner.slice(thought) : "";
    thought = Math.max(thought, inner.length);
    return { words, thoughts: thoughts + more };
  };
}

// What a piece looks like, without its words (they are private): for the logs, when a brain gives no answer
function shapeOf(value: unknown, depth = 0): unknown {
  if (Array.isArray(value)) return depth > 4 ? "[...]" : value.slice(0, 1).map((each) => shapeOf(each, depth + 1));
  if (value && typeof value === "object") {
    if (depth > 4) return "{...}";
    return Object.fromEntries(Object.entries(value).map(([key, each]) =>
      [key, /^(error|errors|message|code|finish_reason|object|model)$/.test(key) && typeof each !== "object" ? String(each).slice(0, 200) : shapeOf(each, depth + 1)]));
  }
  return typeof value === "string" ? `text(${value.length})` : value;
}

// Cloudflare sends a streamed answer as lines that start with "data: ". Sometimes it sends one JSON instead.
async function* piecesOf(reply: Response) {
  if (!(reply.headers.get("Content-Type") ?? "").includes("event-stream")) {
    yield await reply.json().catch(() => ({}));
    return;
  }
  const reader = reply.body!.getReader();
  const decoder = new TextDecoder();
  let waiting = "";
  const parse = (line: string) => {
    const data = line.replace(/^data:\s*/, "").trim();
    if (!line.startsWith("data:") || !data || data === "[DONE]") return null;
    try { return JSON.parse(data); } catch { return null; } // a broken piece: skip it
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      waiting += decoder.decode(value, { stream: true });
      const lines = waiting.split("\n");
      waiting = lines.pop() ?? "";
      for (const line of lines) { const piece = parse(line); if (piece) yield piece; }
    }
    const last = parse(waiting.trim());
    if (last) yield last;
  } finally {
    reader.cancel().catch(() => {}); // stopped early (Stop, or thinking too long): Cloudflare stops writing too
  }
}

const encoder = new TextEncoder();
const piece = (text: string) => encoder.encode(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text } }] })}\n\n`);
const thinking = (text: string) => encoder.encode(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { reasoning: text } }] })}\n\n`);
type Pieces = AsyncGenerator<unknown, void, unknown>;
type Rescue = (thoughts: string) => Promise<Pieces | null>;

// Waits for the brain's first words (or, with Think more, its first thoughts). If it ends without any,
// KOVA tries the next brain instead of showing nothing. The answer then goes to the phone word by word,
// always in the same shape (choices[0].delta.content, and the thoughts in choices[0].delta.reasoning).
// If the brain thinks too long, or stops after thinking without an answer, rescue() asks for the answer directly.
async function startAnswer(reply: Response, streamed: boolean, think: boolean, rescue: Rescue) {
  let pieces: Pieces = piecesOf(reply);
  const seen: unknown[] = [];
  if (!streamed) {
    const read = reader();
    let words = "";
    for await (const each of pieces) { words += read(each).words; if (seen.length < 2) seen.push(shapeOf(each)); }
    return words.trim() ? { json: { choices: [{ index: 0, message: { role: "assistant", content: words } }] } } : { empty: seen };
  }
  let read = reader();
  const started = Date.now();
  let first = { words: "", thoughts: "" };
  let last: unknown = null;
  let thoughts = "";
  for (;;) {
    const { value, done } = await pieces.next();
    if (done) return { empty: [...seen, last && shapeOf(last)] };
    if (seen.length < 3) seen.push(shapeOf(value)); else last = value;
    first = read(value);
    thoughts += first.thoughts;
    if (first.words || (think && first.thoughts)) break;
  }
  let wrote = !!first.words;
  let rescued = false;
  // Thinking too long, or no answer after thinking: the answer comes without more thinking
  const giveUp = async (controller: ReadableStreamDefaultController<Uint8Array>) => {
    if (rescued) return false;
    rescued = true;
    await pieces.return(undefined);
    const next = await rescue(thoughts).catch(() => null);
    if (!next) return false;
    pieces = next;
    read = reader();
    controller.enqueue(thinking("\n"));
    return true;
  };
  return {
    stream: new ReadableStream<Uint8Array>({
      start(controller) {
        if (first.words) controller.enqueue(piece(first.words));
        else controller.enqueue(thinking(first.thoughts));
      },
      // Each time, it sends the next words (or thoughts). Pieces with nothing to show (the last piece that only says
      // it finished) are skipped until something comes: if nothing were sent, the stream would never ask again and the answer would freeze.
      async pull(controller) {
        try {
          for (;;) {
            if (!wrote && think && Date.now() - started > THINK_LIMIT && await giveUp(controller)) continue;
            const { value, done } = await pieces.next();
            if (done) {
              const rest = read(null, true).words; // a last "<" that was waiting
              if (rest) { wrote = true; controller.enqueue(piece(rest)); }
              if (!wrote && await giveUp(controller)) continue;
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              controller.close();
              return;
            }
            const got = read(value);
            if (got.words) { wrote = true; controller.enqueue(piece(got.words)); return; }
            if (got.thoughts && !wrote) {
              thoughts += got.thoughts;
              if (think) { controller.enqueue(thinking(got.thoughts)); return; }
            }
          }
        } catch (error) {
          controller.error(error);
        }
      },
      cancel() { pieces.return(undefined); },
    }),
  };
}

// What KOVA sends to a brain: each brain gets its own switch for thinking, and room for its reasoning
function askFor(model: string, ask: ReturnType<typeof cleanChat> & object, think: boolean, extras: boolean, note = "") {
  const messages = ask.messages.map((message, at) =>
    at === ask.messages.length - 1 && note ? { ...message, content: `${message.content}${note}` } : message);
  if (messages[0]?.role === "system") messages[0] = { ...messages[0], content: `${messages[0].content}${STYLE}` };
  const { think: _think, ...rest } = ask;
  if (REASONS.test(model)) {
    return { ...rest, messages, model, max_tokens: ask.max_tokens + (think ? 3000 : 800), ...(extras ? { reasoning_effort: think ? "medium" : "low" } : {}) };
  }
  return { ...rest, messages, model, ...(extras ? { chat_template_kwargs: { enable_thinking: think } } : {}) };
}

// Only addresses that start like the app's own address can be used to come back
function safeBack(back: unknown, origin: string | null) {
  if (typeof back !== "string") return null;
  try {
    const url = new URL(back);
    if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return null;
    if (origin && url.origin !== origin) return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}

Deno.serve(async (request) => {
  try {
    return await handle(request);
  } catch (error) {
    return answer({ error: String(error instanceof Error ? error.message : error) }, 500);
  }
});

async function handle(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response("ok", { headers: HEADERS });
  if (request.method !== "POST") return answer({ error: "Use POST" }, 405);

  // Who is asking: the app sends the signed-in person's token
  const asPerson = createClient(SUPABASE, ANON, { global: { headers: { Authorization: request.headers.get("Authorization") ?? "" } } });
  // Who is asking, and what they ask, at the same time
  const [{ data: { user } }, asked] = await Promise.all([asPerson.auth.getUser(), request.json().catch(() => ({}))]);
  if (!user) return answer({ error: "Sign in first" }, 401);

  const { action, back, prompt } = asked;
  const admin = createClient(SUPABASE, ADMIN);

  if (action === "delete") {
    const { error } = await admin.auth.admin.deleteUser(user.id); // their usage and premium rows go with it
    return error ? answer({ error: error.message }, 500) : answer({ deleted: true });
  }

  if (action === "chat") {
    if (!CLOUDFLARE_ACCOUNT || !CLOUDFLARE_TOKEN) return answer({ error: "The Online brain isn't turned on yet", off: true }, 503);
    const chat = cleanChat(asked);
    if (!chat) return answer({ error: "That message is too long for the Online brain" }, 400);
    const { data: counted, error } = await admin.rpc("use_cloud", { person: user.id, answer: chat.stream });
    if (error) return answer({ error: error.message }, 500);
    if (!counted.allowed) {
      return answer({ error: counted.why === "messages" ? "No free messages left today" : "The Online brain is resting until tomorrow", limit: counted.why }, 429);
    }
    const { think } = chat;
    const brains = chat.stream ? ANSWER_BRAINS : QUICK_BRAINS;
    const call = (body: unknown) => fetch(`${CLOUDFLARE}/accounts/${CLOUDFLARE_ACCOUNT}/ai/v1/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${CLOUDFLARE_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    // When thinking takes too long or ends without an answer: the answer now, without thinking, from what it thought so far
    const rescue: Rescue = async (thoughts) => {
      const note = thoughts.trim()
        ? `\n\n(Your notes from thinking about this, which the user can't see:\n${thoughts.trim().slice(-6000)}\nNow answer directly, without thinking more.)`
        : "";
      for (const model of brains) {
        for (const extras of [true, false]) {
          const again = await call(askFor(model, chat, false, extras, note)).catch(() => null);
          if (again?.ok && again.body) return piecesOf(again);
          if (again?.status !== 400) break;
        }
      }
      return null;
    };
    let reply: Response | null = null;
    let said = "";
    let silent = 0; // brains that answered with no words
    // Each brain gets up to 3 tries when Cloudflare is only busy (it asks to wait a little), then the next brain
    brains: for (const model of brains) {
      let extras = true; // the thinking switch; if a brain doesn't accept it, it's asked again without
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await wait(attempt * 1500);
        reply = await call(askFor(model, chat, think, extras));
        if (reply.ok && reply.body) {
          const started = await startAnswer(reply, chat.stream, think, rescue);
          if ("stream" in started) {
            // The answer goes to the phone while Cloudflare writes it, word by word. no-transform: nothing on the way may hold words back to compress them.
            return new Response(started.stream, {
              headers: { ...HEADERS, "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
            });
          }
          if ("json" in started) return answer(started.json);
          silent++;
          console.error(`Online brain ${model} gave no words. What came: ${JSON.stringify(started.empty).slice(0, 900)}`);
          continue brains; // try the next brain
        }
        said = (await reply.text().catch(() => "")).slice(0, 400);
        console.error(`Online brain ${model} answered ${reply.status} (try ${attempt + 1}): ${said}`);
        if (reply.status === 400 && extras) { extras = false; attempt--; continue; } // ask again, without the thinking switch
        if (!isBusy(reply.status, said)) break;
      }
      if (isDaily(reply!.status, said)) break; // today's free part is used up: the others won't work either
      // busy, retired, or another problem with this brain: try the next one
    }
    const status = reply?.status ?? 0;
    if (reply?.ok && silent) return answer({ error: "The Online brain gave no answer. Send your message again" }, 502);
    if (isDaily(status, said)) return answer({ error: "The Online brain is full for today. It comes back tomorrow", full: true }, 502);
    if (isBusy(status, said)) return answer({ error: "The Online brain is very busy right now. Send your message again in a minute", busy: true }, 503);
    return answer({ error: `The Online brain had a problem (${status}). Try again in a moment` }, 502);
  }

  if (action === "draw") {
    if (!CLOUDFLARE_ACCOUNT || !CLOUDFLARE_TOKEN) return answer({ allowed: true, problem: "off" }); // the app explains it
    const words = typeof prompt === "string" ? prompt.trim().slice(0, 1500) : "";
    if (words.length < 3) return answer({ error: "Say what the picture should show" }, 400);
    const { data: counted, error } = await admin.rpc("use_picture", { person: user.id });
    if (error) return answer({ error: error.message }, 500);
    if (!counted.allowed) return answer({ allowed: false, made: counted.made, limit: counted.limit });
    const made = await makePicture(words);
    if (!("image" in made)) {
      await admin.rpc("give_back_picture", { person: user.id }); // it didn't work, so it doesn't count
      return answer({ allowed: true, problem: made.problem, made: counted.made - 1, limit: counted.limit });
    }
    return answer({ allowed: true, image: made.image, made: counted.made, limit: counted.limit });
  }

  if (!TOKEN || !PRODUCT) return answer({ error: "Premium isn't set up yet (POLAR_ACCESS_TOKEN or POLAR_PRODUCT_ID is missing)" }, 503);

  if (action === "checkout") {
    const home = safeBack(back, request.headers.get("Origin"));
    const made = await polar("/v1/checkouts/", {
      products: [PRODUCT],
      external_customer_id: user.id, // so Polar knows which KOVA account paid
      customer_email: user.email ?? null,
      success_url: home ? `${home}?premium=thanks` : null,
      metadata: { kova_user: user.id },
    });
    if (!made.ok) return answer({ error: `Polar said no (${made.status})` }, 502);
    return answer({ url: made.data.url });
  }

  if (action === "manage") {
    const made = await polar("/v1/customer-sessions/", { external_customer_id: user.id });
    if (!made.ok) return answer({ error: "You don't have Premium yet" }, 404);
    return answer({ url: made.data.customer_portal_url });
  }

  // refresh: does Polar say this person pays for Premium?
  const state = await polar(`/v1/customers/external/${encodeURIComponent(user.id)}/state`);
  if (!state.ok && state.status !== 404) return answer({ error: `Polar didn't answer (${state.status})` }, 502);
  const paid = (state.ok ? state.data.active_subscriptions ?? [] : [])
    .filter((each: { product_id: string; status: string }) => each.product_id === PRODUCT && ["active", "trialing"].includes(each.status));
  const end = paid.map((each: { current_period_end: string | null }) => each.current_period_end).filter(Boolean).sort().pop();
  // One extra day, so a renewal never leaves anyone locked out for a moment
  const until = end ? new Date(new Date(end).getTime() + 864e5).toISOString() : null;
  const active = paid.length > 0;
  const { error } = await admin.from("premium").upsert({ user_id: user.id, active, until, updated_at: new Date().toISOString() });
  if (error) return answer({ error: error.message }, 500);
  return answer({ premium: active, until });
}

