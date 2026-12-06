"use strict";

// KigKong AI — Chat function (Netlify)
// Secret key ត្រូវនៅក្នុង Netlify Environment Variables ប៉ុណ្ណោះ។

const SUPABASE_URL =
  process.env.SUPABASE_URL || "https://swaqizooyufkhxyazymq.supabase.co";
const SUPABASE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_qroJ7QZZdRO1w27C_i6WQg_ZdKKhI6r";

const AI_PROVIDER = (process.env.AI_PROVIDER || "gemini").toLowerCase();
const AI_MODEL = process.env.AI_MODEL || "gemini-flash-latest";

const LANG_NAMES = {
  km: "Khmer",
  en: "English",
  zh: "Chinese",
  ja: "Japanese",
  ko: "Korean",
  th: "Thai",
  fr: "French"
};

const MAX_MESSAGES = 30;
const MAX_CHARS = 8000;

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body)
  };
}

// ពិនិត្យថាអ្នកហៅជាអ្នកប្រើដែលបាន Login ពិតប្រាកដ
async function verifyUser(token) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }
  });
  if (!res.ok) return null;
  return await res.json();
}

// ===== Provider: Google Gemini =====
async function callGemini({ systemPrompt, messages }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY មិនទាន់ត្រូវបានកំណត់ក្នុង Netlify");
    err.status = 500;
    throw err;
  }

  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(AI_MODEL) +
    ":generateContent";

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }]
      }))
    })
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(
      (data.error && data.error.message) || "AI provider error"
    );
    err.status = res.status;
    throw err;
  }

  const parts =
    data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts;

  const text = Array.isArray(parts)
    ? parts.map((p) => p.text || "").join("")
    : "";

  if (!text) {
    throw new Error("AI មិនបានផ្ដល់ចម្លើយ (អាចត្រូវបានរារាំងដោយតម្រងសុវត្ថិភាព)");
  }
  return text;
}

// បន្ថែម Provider ផ្សេងនៅទីនេះពេលក្រោយ ដោយមិនប៉ះ Frontend
const PROVIDERS = { gemini: callGemini };

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  try {
    const authHeader =
      event.headers.authorization || event.headers.Authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return json(401, { error: "Unauthorized" });

    const user = await verifyUser(token);
    if (!user || !user.id) return json(401, { error: "Unauthorized" });

    let body;
    try {
      body = JSON.parse(event.body || "{}");
    } catch (e) {
      return json(400, { error: "Invalid JSON" });
    }

    const language = LANG_NAMES[body.language] ? body.language : "km";
    const incoming = Array.isArray(body.messages)
      ? body.messages.slice(-MAX_MESSAGES)
      : [];

    const messages = incoming
      .filter(
        (m) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim()
      )
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));

    while (messages.length && messages[0].role !== "user") messages.shift();

    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return json(400, { error: "Last message must be from the user" });
    }

    const provider = PROVIDERS[AI_PROVIDER];
    if (!provider) {
      return json(500, { error: "Unknown AI_PROVIDER: " + AI_PROVIDER });
    }

    const systemPrompt =
      "You are KigKong AI, a friendly and accurate AI assistant. " +
      "Reply in " + LANG_NAMES[language] +
      " unless the user clearly writes in another language. " +
      "Put code inside fenced code blocks. Keep answers clear and reasonably " +
      "short for a phone screen. If you are not sure, say so instead of guessing.";

    const reply = await provider({ systemPrompt, messages });
    return json(200, { reply });
  } catch (error) {
    console.error("chat function error:", error);
    const status = error.status === 429 ? 429 : 500;
    return json(status, { error: error.message || "Server error" });
  }
};
