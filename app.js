"use strict";

// KigKong AI — ចូលគណនីដោយស្វ័យប្រវត្តិ ពេលបើកក្នុងសៀវភៅ Ghost Novel (iframe)
// ផ្ទុកក្រោយ app.js ដូច្នេះប្រើ sb, currentUser, setAuthMessage, t របស់ app.js បាន។
(function () {
  // មិនមែនក្នុង iframe → KigKong ដំណើរការធម្មតា (ចូលគណនីដោយខ្លួនឯង)
  if (window.parent === window) return;

  // ⚠️ ប្តូរអក្សរនេះទៅជាអក្សរសម្ងាត់ផ្ទាល់ខ្លួន (រក្សាឱ្យនៅដដែលរហូត បើប្តូរ អ្នកប្រើចាស់នឹងចូលមិនបាន)
  const LINK_SALT = "kk-ghostnovel-link-v1-CHANGE-ME";

  // ដាក់ domain Ghost Novel របស់អ្នក ដើម្បីទទួលតែពីវា ឧ. ["https://ghostnovel.example.com"]
  // ទទេ = ទទួលពី parent ណាក៏បាន
  const ALLOWED_PARENT_ORIGINS = [];

  const FLAG = "kk_linked";
  let busy = false;

  async function linkPassword(email) {
    const bytes = new TextEncoder().encode("gn-link:" + email + ":" + LINK_SALT);
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    const hex = Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return "Gn!" + hex; // 67 តួអក្សរ (< 72)
  }

  function setFlag(on) {
    try {
      if (on) localStorage.setItem(FLAG, "1");
      else localStorage.removeItem(FLAG);
    } catch (e) { /* ignore */ }
  }

  function hasFlag() {
    try { return localStorage.getItem(FLAG) === "1"; } catch (e) { return false; }
  }

  async function onAuth(d) {
    if (typeof sb === "undefined" || !sb || busy) return;

    // Ghost Novel ចាកចេញ → ចាកចេញពី KigKong ដែរ (តែបើគណនីនេះភ្ជាប់ដោយស្វ័យប្រវត្តិ)
    if (!d.signedIn || !d.email) {
      if (hasFlag() && currentUser) {
        setFlag(false);
        try { await sb.auth.signOut(); } catch (e) { console.error("link signOut error:", e); }
      }
      return;
    }

    const email = String(d.email).trim().toLowerCase();
    if (currentUser && String(currentUser.email || "").toLowerCase() === email) return;

    busy = true;
    if (!currentUser) setAuthMessage(t("loading"), false);

    try {
      const password = await linkPassword(email);

      let res = await sb.auth.signInWithPassword({ email, password });
      if (res.error) {
        // មិនទាន់មានគណនី → បង្កើតដោយស្វ័យប្រវត្តិ
        const up = await sb.auth.signUp({
          email,
          password,
          options: { data: { display_name: d.name || email.split("@")[0] } }
        });
        if (up.error) throw up.error;
        if (!up.data.session) {
          // បើកការបញ្ជាក់អ៊ីមែលក្នុង Supabase ឬអ៊ីមែលនេះមានរួចហើយ
          setAuthMessage(
            "មិនអាចចូលដោយស្វ័យប្រវត្តិបានទេ (អ៊ីមែលនេះប្រហែលមានក្នុង KigKong រួចហើយ)។ សូមចូលដោយខ្លួនឯង។",
            true
          );
          return;
        }
      }
      setFlag(true);
      setAuthMessage("");
    } catch (e) {
      console.error("link auth error:", e);
      setAuthMessage((e && e.message) || t("errorGeneric"), true);
    } finally {
      busy = false;
    }
  }

  window.addEventListener("message", (ev) => {
    if (ev.source !== window.parent) return;
    if (ALLOWED_PARENT_ORIGINS.length && ALLOWED_PARENT_ORIGINS.indexOf(ev.origin) === -1) return;
    const d = ev.data;
    if (d && d.type === "gn-auth") onAuth(d);
  });

  // ប្រាប់ Ghost Novel ថាត្រៀមរួច (វានឹងផ្ញើគណនីមក)
  try { window.parent.postMessage({ type: "kigkong-ready" }, "*"); } catch (e) { /* ignore */ }
})();
