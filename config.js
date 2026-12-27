// Accounts and Premium. Fill this in with the steps in "Kova Mobile - cuentas y Premium.txt".
// While supabaseUrl is empty, KOVA works without accounts and everything is unlocked (good for trying it).
export const ACCOUNTS = {
  supabaseUrl: "", // like https://abcdefgh.supabase.co  (Supabase > Project Settings > API)
  supabaseKey: "", // the "anon" / "publishable" key, from the same page. Never the "service_role" key.
  google: true, // show "Continue with Google"
  apple: true, // show "Continue with Apple" (needs an Apple Developer account)
  email: true, // show sign-in with an email code
  freeMessages: 5, // messages a day without Premium. Must be the same number as in supabase/setup.sql
  price: "$4.99 a month",
  contact: "", // your email, shown in the privacy policy and the terms
};
