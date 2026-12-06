// KigKong AI — Chat function (Vercel Serverless Function)
// ទីតាំងក្នុង Repo: api/chat.js  →  ផ្លូវហៅ: /api/chat
// Secret key ត្រូវនៅក្នុង Vercel Environment Variables ប៉ុណ្ណោះ។

const SUPABASE_URL =
  process.env.SUPABASE_URL || "https://swaqizooyufkhxyazymq.supabase.co";
const SUPABASE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_qroJ7QZZdRO1w27C_i6WQg_ZdKKhI6r";

const AI_PROVIDER = (process.env.AI_PROVIDER || "gemini").toLowerCase();
const AI_MODEL = process.env.AI_MODEL || "gemini-3.5-flash-lite";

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

// ===== រូបភាព (Vision) =====
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGES_PER_MESSAGE = 3;
const MAX_IMAGES_TOTAL = 6;
const MAX_IMAGE_CHARS = 2000000; // base64 characters ក្នុងមួយរូប (~1.5MB)
const MAX_BODY_CHARS = 4000000; // Vercel កំណត់ប្រហែល 4.5MB

function cleanImages(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (img) =>
        img &&
        ALLOWED_MIME.includes(img.mime) &&
        typeof img.data === "string" &&
        img.data.length > 0 &&
        img.data.length <= MAX_IMAGE_CHARS &&
        /^[A-Za-z0-9+/=]+$/.test(img.data)
    )
    .slice(0, MAX_IMAGES_PER_MESSAGE);
}

function send(res, status, body) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.send(JSON.stringify(body));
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
    const err = new Error("GEMINI_API_KEY មិនទាន់ត្រូវបានកំណត់ក្នុង Vercel");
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
      contents: messages.map((m) => {
        const parts = [];
        (m.images || []).forEach((img) => {
          parts.push({ inlineData: { mimeType: img.mime, data: img.data } });
        });
        parts.push({ text: m.content });
        return { role: m.role === "assistant" ? "model" : "user", parts };
      })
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

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return send(res, 405, { error: "Method not allowed" });
  }

  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return send(res, 401, { error: "Unauthorized" });

    const user = await verifyUser(token);
    if (!user || !user.id) return send(res, 401, { error: "Unauthorized" });

    const contentLength = parseInt(req.headers["content-length"] || "0", 10);
    if (contentLength > MAX_BODY_CHARS) {
      return send(res, 413, { error: "Request too large" });
    }

    // Vercel បំលែង JSON body ជា object ឱ្យស្វ័យប្រវត្តិ
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body || "{}");
      } catch (e) {
        return send(res, 400, { error: "Invalid JSON" });
      }
    }
    if (!body || typeof body !== "object") {
      return send(res, 400, { error: "Invalid JSON" });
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
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, MAX_CHARS),
        images: m.role === "user" ? cleanImages(m.images) : []
      }));

    // កំណត់ចំនួនរូបភាពសរុប (រក្សារូបថ្មីបំផុត)
    let imagesLeft = MAX_IMAGES_TOTAL;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].images.length > imagesLeft) {
        messages[i].images = messages[i].images.slice(0, imagesLeft);
      }
      imagesLeft -= messages[i].images.length;
    }

    while (messages.length && messages[0].role !== "user") messages.shift();

    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return send(res, 400, { error: "Last message must be from the user" });
    }

    const provider = PROVIDERS[AI_PROVIDER];
    if (!provider) {
      return send(res, 500, { error: "Unknown AI_PROVIDER: " + AI_PROVIDER });
    }

    const systemPrompt =
      "You are KigKong AI, a friendly and accurate AI assistant. " +
      "Reply in " + LANG_NAMES[language] +
      " unless the user clearly writes in another language. " +
      "Put code inside fenced code blocks. Keep answers clear and reasonably " +
      "short for a phone screen. If you are not sure, say so instead of guessing. " +
      "You CAN create files for the user. The KigKong AI app turns every fenced code " +
      "block into a downloadable file (Download button), shows a Preview button for " +
      "HTML, makes a Download ZIP button when there are several blocks, and puts a " +
      "PDF button under every answer. So when the user asks for a file, website, " +
      "ZIP, PDF or document, NEVER say you cannot send files and NEVER tell them to " +
      "use Notepad or a computer. Write the full content in fenced blocks and tell " +
      "them in one short sentence to tap Download, Download ZIP or PDF under the answer. " +
      "When you write code or files, always use fenced code blocks that start with the " +
      "language and a file name, like ```html index.html or ```css style.css. For " +
      "a website with several files, use one block per file and link them by those " +
      "exact file names. If the user wants a document or PDF, write it in clear " +
      "Markdown; the app has a PDF button under every answer. " +
      "When the user attaches images, look at them carefully and answer about them. " +
      "A tag like [📷 1] in a message means that many images were attached; " +
      "if those images are not visible to you any more, ask the user to send them again.";

    const reply = await provider({ systemPrompt, messages });
    return send(res, 200, { reply });
  } catch (error) {
    console.error("chat function error:", error);
    const status = error.status === 429 ? 429 : 500;
    return send(res, status, { error: error.message || "Server error" });
  }
};
