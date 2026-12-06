"use strict";

// KigKong AI — Supabase client (Frontend)
// ប្រើតែ Publishable key ប៉ុណ្ណោះ។ កុំដាក់ service_role/secret key នៅទីនេះ។

const SUPABASE_URL = "https://swaqizooyufkhxyazymq.supabase.co";
const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_qroJ7QZZdRO1w27C_i6WQg_ZdKKhI6r";

let supabaseClient = null;

function initSupabase() {
  try {
    if (supabaseClient) {
      return supabaseClient;
    }

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      console.error("Supabase library មិនទាន់ត្រូវបានផ្ទុក។");
      return null;
    }

    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY
    );
    return supabaseClient;
  } catch (error) {
    console.error("initSupabase error:", error);
    return null;
  }
}

async function checkSupabaseConnection() {
  const client = initSupabase();

  if (!client) {
    return { ok: false, message: "មិនអាចចាប់ផ្ដើម Supabase បានទេ។" };
  }

  try {
    const { error } = await client
      .from("profiles")
      .select("id", { count: "exact", head: true });

    if (error) {
      console.error("Supabase query error:", error);
      return { ok: false, message: "ភ្ជាប់មិនបាន៖ " + error.message };
    }

    return { ok: true, message: "ភ្ជាប់ Supabase ជោគជ័យ។" };
  } catch (error) {
    console.error("checkSupabaseConnection error:", error);
    return { ok: false, message: "មានបញ្ហាក្នុងការភ្ជាប់ Supabase។" };
  }
}
