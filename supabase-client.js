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
    console.warn("Fallback Supabase module CDN failed or timed out; trying the standalone browser build:", fallbackCdnError);
    try {
      await new Promise((resolve, reject) => {
        if (window.supabase?.createClient) return resolve();
        const script = document.createElement("script");
        const timeoutId = window.setTimeout(() => {
          script.remove();
          reject(new Error("Standalone Supabase CDN timed out after 6000ms"));
        }, 6000);
        script.src = "https://unpkg.com/@supabase/supabase-js@2.119.0/dist/umd/supabase.js";
        script.async = true;
        script.onload = () => {
          window.clearTimeout(timeoutId);
          if (window.supabase?.createClient) resolve();
          else reject(new Error("Standalone Supabase CDN loaded without exposing createClient"));
        };
        script.onerror = () => {
          window.clearTimeout(timeoutId);
          reject(new Error("Standalone Supabase CDN failed to load"));
        };
        document.head.append(script);
      });
      createClient = window.supabase.createClient;
    } catch (standaloneCdnError) {
      const startupStatus = document.querySelector("#status");
      const startupRetry = document.querySelector("#startup-retry");
      if (startupStatus) startupStatus.textContent = "تعذر تحميل خدمة تسجيل الدخول من مصادر الشبكة. افحص الاتصال ثم أعد المحاولة.";
      if (startupRetry) startupRetry.hidden = false;
      console.error("All Supabase CDN sources failed or timed out:", standaloneCdnError);
      throw standaloneCdnError;
    }
  }
}

const SUPABASE_URL = "https://nnsleztgbqeuqavkhrpw.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_0V7aL9rnFz5hFjKoPhz2ig_mSbxBK-T";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
});
