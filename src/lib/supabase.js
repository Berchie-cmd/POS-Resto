import { createClient } from "@supabase/supabase-js";

let client;

export function getSupabaseClient() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect to Supabase.");
  }

  if (!client) client = createClient(url, anonKey);
  return client;
}
