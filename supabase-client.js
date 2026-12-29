// Shared Supabase client. The small auth bootstrap imports this module before
// the main application so session restoration can overlap with app initialization.
// A stalled third-party CDN must not leave the whole app waiting forever.
async function importSupabaseWithTimeout(url, label, timeoutMs = 6000) {
  let timeoutId;
  try {
    return await Promise.race([
      import(url),
      new Promise((_, reject) => {
        timeoutId = window.setTimeout(() => {
          reject(new Error(label + " timed out after " + timeoutMs + "ms"));
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timeoutId) window.clearTimeout(timeoutId);
  }
}

let createClient;
try {
  ({ createClient } = await importSupabaseWithTimeout(
    "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/+esm",
    "Primary Supabase CDN"
  ));
} catch (primaryCdnError) {
  console.warn("Primary Supabase module CDN failed or timed out; trying fallback:", primaryCdnError);
  try {
    ({ createClient } = await importSupabaseWithTimeout(
      "https://esm.sh/@supabase/supabase-js@2.119.0",
      "Fallback Supabase CDN"
    ));
  } catch (fallbackCdnError) {
    const startupStatus = document.querySelector("#status");
    const startupRetry = document.querySelector("#startup-retry");
    if (startupStatus) startupStatus.textContent = "تعذر تحميل خدمة تسجيل الدخول. أعد المحاولة بعد قليل.";
    if (startupRetry) startupRetry.hidden = false;
    console.error("Both Supabase module CDNs failed or timed out:", fallbackCdnError);
    throw fallbackCdnError;
  }
}

const SUPABASE_URL = "https://nnsleztgbqeuqavkhrpw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0V7aL9rnFz5hFjKoPhz2ig_mSbxBK-T";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
});
