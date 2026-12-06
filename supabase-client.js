"use strict";

// KigKong AI — Supabase client (ត្រូវផ្ទុកក្រោយ supabase.min.js)
const KK_SUPABASE_URL = "https://swaqizooyufkhxyazymq.supabase.co";
const KK_SUPABASE_KEY = "sb_publishable_qroJ7QZZdRO1w27C_i6WQg_ZdKKhI6r";

function initSupabase() {
  try {
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      console.error("supabase library not loaded (supabase.min.js)");
      return null;
    }
    return window.supabase.createClient(KK_SUPABASE_URL, KK_SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
  } catch (error) {
    console.error("initSupabase error:", error);
    return null;
  }
}
