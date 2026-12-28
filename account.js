// KOVA's accounts and Premium, with Supabase (sign-in and counting messages) and Polar (payments).
// The phone keeps a copy of your plan, so KOVA still works for a while without the internet.
import { ACCOUNTS } from "./config.js";

const CACHE = "kova-plan";
const OFFLINE_PREMIUM_DAYS = 7; // how long Premium keeps working on the phone without checking
let client = null;

export const accountsOn = !!(window.KOVA_TEST_SUPABASE || (ACCOUNTS.supabaseUrl && !window.KOVA_TEST_NO_ACCOUNTS));
export const options = { ...ACCOUNTS, ...(window.KOVA_TEST_ACCOUNTS || {}) }; // tests can show every button

function appUrl() {
  return location.origin + location.pathname.replace(/index\.html$/, "");
}

// The UTC day: the server counts by it, so everybody's day changes at the same moment
export function utcDay(time = Date.now()) {
  return new Date(time).toISOString().slice(0, 10);
}

export function resetTime() {
  const next = new Date();
  next.setUTCHours(24, 0, 0, 0);
  const time = next.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return next.toDateString() === new Date().toDateString() ? time : `${time} tomorrow`;
}

function readPlan() {
  try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch (error) { return null; }
}
function writePlan(plan) {
  try { localStorage.setItem(CACHE, JSON.stringify({ ...plan, checked: Date.now() })); } catch (error) { /* fine */ }
  return plan;
}

export function init() {
  if (!accountsOn || client) return client;
  client = window.KOVA_TEST_SUPABASE || window.supabase.createClient(ACCOUNTS.supabaseUrl, ACCOUNTS.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
  });
  return client;
}

export async function currentUser() {
  if (!client) return null;
  const { data } = await client.auth.getSession(); // works without the internet: it's kept on the phone
  return (data && data.session && data.session.user) || null;
}

export function onChange(callback) {
  if (client) client.auth.onAuthStateChange((event, session) => callback(event, session && session.user));
}

export async function signIn(provider) {
  const { error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: appUrl() } });
  if (error) throw error;
}

export async function sendCode(email) {
  const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: appUrl(), shouldCreateUser: true } });
  if (error) throw error;
}

export async function checkCode(email, code) {
  const { error } = await client.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) throw error;
}

// Keeps, with your account, which terms you accepted and when
export async function rememberTerms(version) {
  if (!client) return;
  const { error } = await client.auth.updateUser({ data: { terms_accepted: version, terms_accepted_at: new Date().toISOString() } });
  if (error) throw error;
}

export async function signOut() {
  try { localStorage.removeItem(CACHE); } catch (error) { /* fine */ }
  if (client) await client.auth.signOut();
}

// ---------------------------------------------------------------- the plan

const unlimited = { premium: true, used: 0, limit: Infinity, allowed: true, free: true };

export function plan() {
  if (!accountsOn) return unlimited;
  const kept = readPlan();
  if (!kept) return { premium: false, used: 0, limit: ACCOUNTS.freeMessages };
  const premium = kept.premium && (!kept.until || new Date(kept.until) > new Date()) &&
    Date.now() - kept.checked < OFFLINE_PREMIUM_DAYS * 864e5;
  const used = kept.day === utcDay() ? kept.used : 0;
  return { ...kept, premium, used, limit: kept.limit || ACCOUNTS.freeMessages };
}

export const isPremium = () => plan().premium;

// Asks the server how things are. Without the internet, the phone's copy answers.
export async function status() {
  if (!accountsOn) return unlimited;
  try {
    const { data, error } = await client.rpc("kova_status");
    if (error) throw error;
    return writePlan({ ...data, day: utcDay() });
  } catch (error) {
    return { ...plan(), offline: true };
  }
}

// Asks KOVA's server function. Its own error message is shown, not just "non-2xx status code".
async function callServer(body) {
  const { data, error } = await client.functions.invoke("kova-premium", { body });
  if (error) {
    let said = "";
    try { said = (await error.context.json()).error || ""; } catch (problem) { /* no message */ }
    throw new Error(said || error.message);
  }
  if (data && data.error) throw new Error(data.error);
  return data;
}

// Checks with Polar if you paid, and tells the server
export async function refresh() {
  if (!accountsOn) return unlimited;
  const data = await callServer({ action: "refresh" });
  const now = await status();
  return writePlan({ ...now, premium: !!data.premium || now.premium, until: data.until || now.until });
}

// Can you send one more message? Asks the server without counting it (the phone's copy without internet).
// The message is counted only after KOVA answers, so a failed answer doesn't use one.
export async function canSend() {
  if (!accountsOn) return unlimited;
  const kept = plan();
  if (kept.premium && Date.now() - (readPlan() || {}).checked < 6 * 36e5) return { ...kept, allowed: true }; // checked lately: no wait
  const now = await status();
  return { ...now, allowed: !!now.premium || now.used < now.limit };
}

// One message, after KOVA answered. The server counts it, so the limit is the same on every phone.
export async function useMessage() {
  if (!accountsOn) return unlimited;
  const kept = plan();
  if (kept.premium && Date.now() - (readPlan() || {}).checked < 6 * 36e5) return { ...kept, allowed: true }; // checked lately: no wait
  try {
    const { data, error } = await client.rpc("use_message");
    if (error) throw error;
    return writePlan({ ...data, day: utcDay() });
  } catch (error) {
    // No internet: the phone counts, with the same limit
    if (kept.premium) return { ...kept, allowed: true, offline: true };
    const used = kept.used + 1;
    if (used > kept.limit) return { ...kept, allowed: false, offline: true };
    writePlan({ ...readPlan(), premium: false, used, day: utcDay(), limit: kept.limit });
    return { ...kept, used, allowed: true, offline: true };
  }
}

const ask = (action) => callServer({ action, back: appUrl() });

// A picture from words, made on the server (it counts the pictures of each day)
export async function draw(prompt) {
  if (!accountsOn) return { allowed: true, problem: "off" };
  return callServer({ action: "draw", prompt }); // { allowed, image (base64 JPEG) or problem, made, limit }
}

export const checkoutUrl = async () => (await ask("checkout")).url;
export const manageUrl = async () => (await ask("manage")).url;
export async function deleteAccount() {
  await ask("delete");
  await signOut();
}
