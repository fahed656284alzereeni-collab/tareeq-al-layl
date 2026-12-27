const SUPABASE_URL = "https://nnsleztgbqeuqavkhrpw.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_0V7aL9rnFz5hFjKoPhz2ig_mSbxBK-T";
const MODEL = process.env.MERSAL_AI_MODEL || "@cf/meta/llama-3.1-8b-instruct";
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 8;
const requestWindows = globalThis.__mersalAIRequestWindows || (globalThis.__mersalAIRequestWindows = new Map());

export const maxDuration = 30;

async function authenticate(request) {
  const token = String(request.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const response = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + token }
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  return user?.id ? user : null;
}

function rateLimited(userId) {
  const now = Date.now();
  const current = requestWindows.get(userId);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    requestWindows.set(userId, { startedAt: now, count: 1 });
    return false;
  }
  current.count += 1;
  return current.count > MAX_REQUESTS_PER_WINDOW;
}

function extractText(data) {
  if (typeof data.output_text === "string") return data.output_text.trim();
  const parts = [];
  for (const item of data.output || []) {
    if (item.type !== "message") continue;
    for (const part of item.content || []) {
      if (part.type === "output_text" && typeof part.text === "string") parts.push(part.text);
    }
  }
  return parts.join("\n").trim();
}

export default async function handler(request, response) {
  const origin = request.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== request.headers.host) return response.status(403).json({ code: "origin-not-allowed" });
    } catch { return response.status(403).json({ code: "origin-not-allowed" }); }
  }
  response.setHeader("Cache-Control", "no-store");
  if (request.method === "OPTIONS") {
    response.setHeader("Allow", "POST, OPTIONS");
    return response.status(204).end();
  }
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST, OPTIONS");
    return response.status(405).json({ code: "method-not-allowed" });
  }
  const cloudflareAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const cloudflareApiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!cloudflareAccountId || !cloudflareApiToken) return response.status(503).json({ code: "cloudflare-ai-not-configured" });

  try {
    const user = await authenticate(request);
    if (!user) return response.status(401).json({ code: "not-authenticated" });
    if (rateLimited(user.id)) return response.status(429).json({ code: "rate-limit" });

    const body = request.body && typeof request.body === "object" ? request.body : {};
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length || messages.length > 16) return response.status(400).json({ code: "invalid-messages" });

    const safeMessages = [];
    let totalCharacters = 0;
    for (const message of messages) {
      if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string") {
        return response.status(400).json({ code: "invalid-message" });
      }
      const content = message.content.trim();
      if (!content || content.length > 6000) return response.status(400).json({ code: "invalid-message-length" });
      totalCharacters += content.length;
      if (totalCharacters > 20000) return response.status(413).json({ code: "conversation-too-long" });
      safeMessages.push({ role: message.role, content });
    }
    if (safeMessages[safeMessages.length - 1].role !== "user") {
      return response.status(400).json({ code: "last-message-must-be-user" });
    }

    const upstream = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(cloudflareAccountId) + "/ai/run/" + encodeURIComponent(MODEL)", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + cloudflareApiToken,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messages: [
          { role: "system", content: "You are Mersal AI, the official assistant inside the Mersal messaging app. Be friendly, practical, accurate, and concise. Reply in the same language as the user, including Arabic or English. If the user writes in Jordanian Arabic, respond naturally in Jordanian Arabic. Never claim to be a human or a real Mersal user. You cannot see the user's Mersal chats, contacts, files, or profile unless the user explicitly includes information in this conversation. Do not claim to have performed actions in Mersal. Protect user privacy and ask before handling sensitive information." },
          ...safeMessages
        ],
        max_tokens: 1000
      })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok || data?.success === false) {
      const providerCode = String(data?.errors?.[0]?.code || data?.errors?.[0]?.message || "cloudflare-ai-request-failed");
      console.error("Mersal AI Cloudflare request failed:", upstream.status, providerCode);
      const safeStatus = [401, 403, 429, 503].includes(upstream.status) ? upstream.status : 502;
      const safeCode = upstream.status === 401 || upstream.status === 403 ? "cloudflare-auth-failed"
        : upstream.status === 429 ? "cloudflare-rate-limit"
        : upstream.status === 503 ? "cloudflare-ai-unavailable"
        : "cloudflare-ai-request-failed";
      return response.status(safeStatus).json({ code: safeCode });
    }
    const reply = typeof data?.result?.response === "string" ? data.result.response.trim() : extractText(data);
    if (!reply) return response.status(502).json({ code: "empty-ai-response" });
    return response.status(200).json({ reply });
  } catch (error) {
    console.error("Mersal AI endpoint failed:", error?.message || "unknown-error");
    return response.status(500).json({ code: "ai-request-failed" });
  }
}
