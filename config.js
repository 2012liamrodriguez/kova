// Accounts and Premium. Fill this in with the steps in "Kova Mobile - cuentas y Premium.txt".
// While supabaseUrl is empty, KOVA works without accounts and everything is unlocked (good for trying it).
export const ACCOUNTS = {
  supabaseUrl: "https://ukrfrckgdpoifmktfdby.supabase.co", // the "kova" project in Supabase
  supabaseKey: "sb_publishable_FjZC6wNjo_7-SWHbhuqHOg_w6GRgFEJ", // the publishable key: made to be public. Never the "secret" or "service_role" key.
  google: false, // show "Continue with Google" (turn on after setting up Google in Supabase > Authentication > Providers)
  apple: false, // show "Continue with Apple" (needs an Apple Developer account)
  email: true, // show sign-in with an email code
  freeMessages: 5, // messages a day without Premium. Must be the same number as in supabase/setup.sql
  price: "$4.99 a month",
  contact: "", // your email, shown in the privacy policy and the terms
};
