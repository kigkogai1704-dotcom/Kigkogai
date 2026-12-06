"use strict";

// KigKong AI — Voice conversation (like Gemini Live)
// ប្រើ Web Speech API: SpeechRecognition (ស្តាប់) + speechSynthesis (និយាយ)
// ត្រូវដាក់ក្រោម app.js ក្នុង index.html

(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  const LOCALES = {
    km: "km-KH", en: "en-US", zh: "zh-CN", ja: "ja-JP",
    ko: "ko-KR", th: "th-TH", fr: "fr-FR"
  };

  const LABELS = {
    km: {
      listening: "កំពុងស្តាប់...",
      thinking: "កំពុងគិត...",
      speaking: "កំពុងនិយាយ... (ចុចដើម្បីរំលង)",
      stop: "បញ្ចប់",
      noSupport: "កម្មវិធីរុករកនេះមិនគាំទ្រការស្តាប់សំឡេងទេ។ សូមប្រើ Chrome ឬ Safari។",
      noMic: "សូមអនុញ្ញាតឱ្យប្រើមីក្រូហ្វូន។",
      micError: "មានបញ្ហាជាមួយមីក្រូហ្វូន/សេវាស្តាប់សំឡេង។"
    },
    en: {
      listening: "Listening...",
      thinking: "Thinking...",
      speaking: "Speaking... (tap to skip)",
      stop: "End",
      noSupport: "This browser does not support voice input. Please use Chrome or Safari.",
      noMic: "Please allow microphone access.",
      micError: "Microphone / speech service error."
    }
  };

  function L(key) {
    const set = LABELS[currentLang] || LABELS.en;
    return set[key] || LABELS.en[key];
  }

  let active = false;
  let state = "idle"; // idle | listening | thinking | speaking
  let rec = null;
  let overlay = null;
  let statusEl = null;
  let subEl = null;
  let orbEl = null;

  // ===== UI =====
  function injectStyle() {
    const st = document.createElement("style");
    st.textContent =
      "@keyframes kkPulse{0%,100%{transform:scale(1);opacity:.85}50%{transform:scale(1.18);opacity:1}}" +
      "#voice-overlay{position:fixed;inset:0;z-index:980;background:rgba(13,17,34,.97);" +
      "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:24px;text-align:center}" +
      "#voice-orb{width:130px;height:130px;border-radius:50%;" +
      "background:radial-gradient(circle at 30% 30%,#5bd4ff,#8069ff 55%,#ff7ad9);" +
      "box-shadow:0 0 50px rgba(128,105,255,.65)}" +
      "#voice-orb.listening{animation:kkPulse 1.4s ease-in-out infinite}" +
      "#voice-orb.thinking{animation:kkPulse .7s ease-in-out infinite;filter:saturate(.6)}" +
      "#voice-orb.speaking{animation:kkPulse 2.2s ease-in-out infinite}" +
      "#voice-status{color:#fff;font-size:18px;font-weight:bold}" +
      "#voice-sub{color:#aeb5ca;font-size:15px;line-height:1.6;max-height:30vh;overflow-y:auto;max-width:520px}" +
      "#voice-stop{background:#3a1d28;color:#ffb3b3;border:1px solid #7a3345;border-radius:14px;" +
      "padding:12px 28px;font-size:16px;font-weight:bold}" +
      "#voice-btn{flex:0 0 auto}";
    document.head.appendChild(st);
  }

  function buildOverlay() {
    overlay = document.createElement("div");
    overlay.id = "voice-overlay";
    overlay.classList.add("hidden");

    orbEl = document.createElement("div");
    orbEl.id = "voice-orb";

    statusEl = document.createElement("div");
    statusEl.id = "voice-status";

    subEl = document.createElement("div");
    subEl.id = "voice-sub";

    const stopBtn = document.createElement("button");
    stopBtn.id = "voice-stop";
    stopBtn.type = "button";
    stopBtn.addEventListener("click", stopVoice);

    overlay.appendChild(orbEl);
    overlay.appendChild(statusEl);
    overlay.appendChild(subEl);
    overlay.appendChild(stopBtn);

    // ចុចលើរង្វង់ពេល AI កំពុងនិយាយ = រំលង ហើយស្តាប់ភ្លាម
    orbEl.addEventListener("click", () => {
      if (state === "speaking") {
        window.speechSynthesis.cancel();
        listen();
      }
    });

    document.body.appendChild(overlay);
  }

  function setState(s, sub) {
    state = s;
    if (!overlay) return;
    orbEl.className = s;
    statusEl.textContent = L(s);
    overlay.querySelector("#voice-stop").textContent = L("stop");
    if (sub !== undefined) subEl.textContent = sub;
  }

  // ===== Listening =====
  function listen() {
    if (!active) return;
    let finalText = "";
    let fatal = false;

    try {
      rec = new SR();
    } catch (e) {
      alert(L("noSupport"));
      stopVoice();
      return;
    }

    rec.lang = LOCALES[currentLang] || "en-US";
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      subEl.textContent = finalText + interim;
    };

    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      fatal = true;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        alert(L("noMic"));
      } else {
        alert(L("micError") + " (" + e.error + ")");
      }
      stopVoice();
    };

    rec.onend = () => {
      if (!active || fatal || state !== "listening") return;
      const text = finalText.trim();
      if (text) handleUserSpeech(text);
      else listen(); // មិនមានសំឡេង: ស្តាប់បន្ត
    };

    setState("listening", "");
    try {
      rec.start();
    } catch (e) {
      console.error("rec.start error:", e);
    }
  }

  // ===== Send to AI (ប្រើ sendMessage ដែលមានស្រាប់) =====
  async function handleUserSpeech(text) {
    setState("thinking", text);
    $("message").value = text;

    try {
      await sendMessage();
    } catch (e) {
      console.error("voice sendMessage error:", e);
    }
    if (!active) return;

    const last = messages[messages.length - 1];
    if (last && last.role === "assistant" && last.content) {
      speak(last.content);
    } else {
      listen();
    }
  }

  // ===== Speaking =====
  function cleanForSpeech(text) {
    return String(text)
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s*[*\-•]\s+/gm, "")
      .replace(/[*_#>]/g, "")
      .replace(/\s+\n/g, "\n")
      .trim();
  }

  function splitChunks(text) {
    const parts = text.split(/(?<=[.!?។៕。！？\n])\s*/);
    const chunks = [];
    let cur = "";
    parts.forEach((p) => {
      if (!p) return;
      if ((cur + p).length > 180 && cur) {
        chunks.push(cur);
        cur = p;
      } else {
        cur += (cur ? " " : "") + p;
      }
    });
    if (cur) chunks.push(cur);
    return chunks;
  }

  function pickVoice(locale) {
    const voices = window.speechSynthesis.getVoices() || [];
    const code = locale.split("-")[0].toLowerCase();
    return (
      voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(code)) ||
      null
    );
  }

  function speak(text) {
    const clean = cleanForSpeech(text);
    if (!clean || !window.speechSynthesis) {
      listen();
      return;
    }

    const locale = LOCALES[currentLang] || "en-US";
    const voice = pickVoice(locale);
    const chunks = splitChunks(clean);
    let idx = 0;

    window.speechSynthesis.cancel();
    setState("speaking", clean.slice(0, 300));

    function next() {
      if (!active) return;
      if (idx >= chunks.length) {
        listen();
        return;
      }
      const u = new SpeechSynthesisUtterance(chunks[idx++]);
      u.lang = locale;
      if (voice) u.voice = voice;
      u.rate = 1;
      u.onend = next;
      u.onerror = next;
      window.speechSynthesis.speak(u);
    }
    next();
  }

  // ===== Start / Stop =====
  function startVoice() {
    if (!SR) {
      alert(L("noSupport"));
      return;
    }
    if (!currentUser) return;
    active = true;
    overlay.classList.remove("hidden");
    listen();
  }

  function stopVoice() {
    active = false;
    state = "idle";
    try { if (rec) { rec.onend = null; rec.abort(); } } catch (e) { /* ignore */ }
    try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    if (overlay) overlay.classList.add("hidden");
  }

  // ===== Init =====
  function init() {
    injectStyle();
    buildOverlay();

    const composer = document.querySelector(".composer");
    const sendBtn = $("send-btn");
    if (!composer || !sendBtn) return;

    const btn = document.createElement("button");
    btn.id = "voice-btn";
    btn.className = "icon-btn";
    btn.type = "button";
    btn.textContent = "🎙️";
    btn.addEventListener("click", startVoice);
    composer.insertBefore(btn, sendBtn);

    // ផ្ទុកបញ្ជីសំឡេងជាមុន (Chrome ផ្ទុកយឺត)
    if (window.speechSynthesis) window.speechSynthesis.getVoices();
  }

  init();
})();
