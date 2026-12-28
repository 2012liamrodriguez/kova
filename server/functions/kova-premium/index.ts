// KOVA Premium, on Supabase's servers. The app calls it to:
//   checkout -> the Polar page where people pay for Premium
//   refresh  -> asks Polar if this person has Premium, and writes it down
//   manage   -> Polar's page to cancel or change the payment card
//   delete   -> erases this person's account
//   draw     -> makes a picture with Cloudflare's free picture maker (FLUX.1 schnell)
//   chat     -> the Online brain: answers with a model on Cloudflare (Gemma 4), for phones that can't run KOVA's brain inside
// Secrets it needs (Supabase > Edge Functions > Secrets):
//   POLAR_ACCESS_TOKEN  an Organization Access Token from Polar (Settings > Developers)
//   POLAR_PRODUCT_ID    the ID of the "KOVA Premium" product in Polar
//   POLAR_SERVER        "sandbox" while testing, "production" when it's real
//   CLOUDFLARE_ACCOUNT_ID  your Cloudflare account ID (for pictures)
//   CLOUDFLARE_API_TOKEN   a Cloudflare API token with "Workers AI" permission (for pictures and the Online brain)
//   KOVA_BRAIN_MODELS      optional: Cloudflare models for the Online brain, best first, separated by commas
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

// The Online brain, best first. When Cloudflare retires a model, KOVA goes on with the next one by itself.
// Gemma 4 (26B, 4B active) is fast, cheap and very good in Spanish: about 450 answers a day fit in Cloudflare's free part.
const BRAINS = (Deno.env.get("KOVA_BRAIN_MODELS") ?? "@cf/google/gemma-4-26b-a4b-it,@cf/zai-org/glm-4.7-flash,@cf/openai/gpt-oss-20b")
  .split(",").map((name) => name.trim()).filter(Boolean);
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

// One picture from a description in English. Gives back the picture as base64 JPEG.
async function makePicture(prompt: string) {
  const reply = await fetch(`${CLOUDFLARE}/accounts/${CLOUDFLARE_ACCOUNT}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
    method: "POST",
    headers: { Authorization: `Bearer ${CLOUDFLARE_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, steps: 4, seed: Math.floor(Math.random() * 2 ** 31) }),
  });
  const data = await reply.json().catch(() => ({}));
  const image = data?.result?.image ?? data?.image;
  if (reply.ok && typeof image === "string" && image.length > 100) return { image };
  const said = JSON.stringify(data?.errors ?? data).slice(0, 300);
  if (isDaily(reply.status, said)) return { problem: "full" };
  return { problem: isBusy(reply.status, said) ? "busy" : `the picture maker answered ${reply.status}: ${said}` };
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
  };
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
  const { data: { user } } = await asPerson.auth.getUser();
  if (!user) return answer({ error: "Sign in first" }, 401);

  const asked = await request.json().catch(() => ({}));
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
    let reply: Response | null = null;
    let said = "";
    // Each brain gets up to 3 tries when Cloudflare is only busy (it asks to wait a little), then the next brain
    brains: for (const model of BRAINS) {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await wait(attempt * 1500);
        reply = await fetch(`${CLOUDFLARE}/accounts/${CLOUDFLARE_ACCOUNT}/ai/v1/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${CLOUDFLARE_TOKEN}`, "Content-Type": "application/json" },
          body: JSON.stringify({ ...chat, model }),
        });
        if (reply.ok && reply.body) break brains;
        said = (await reply.text().catch(() => "")).slice(0, 400);
        console.error(`Online brain ${model} answered ${reply.status} (try ${attempt + 1}): ${said}`);
        if (!isBusy(reply.status, said)) break;
      }
      if (isBusy(reply!.status, said) || GONE.test(said)) continue; // busy or retired: try the next brain
      break; // a real problem (or today's free part is used up): the others won't work either
    }
    if (!reply || !reply.ok || !reply.body) {
      const status = reply?.status ?? 0;
      if (isDaily(status, said)) return answer({ error: "The Online brain is full for today. It comes back tomorrow", full: true }, 502);
      if (isBusy(status, said)) return answer({ error: "The Online brain is very busy right now. Send your message again in a minute", busy: true }, 503);
      return answer({ error: `The Online brain had a problem (${status}). Try again in a moment` }, 502);
    }
    // The answer goes to the phone while Cloudflare writes it, word by word
    return new Response(reply.body, {
      headers: { ...HEADERS, "Content-Type": chat.stream ? "text/event-stream" : "application/json", "Cache-Control": "no-cache" },
    });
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

