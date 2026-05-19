import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hzgxuomtabdwerekdaui.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_EVADV5ZvnLVUbwWYkrkm5w_P7-StJLY";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
export const LEAGUE_ID = "main";
