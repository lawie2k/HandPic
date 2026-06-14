import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_KEY in environment variables");
}

const supabase = createClient(supabaseUrl, supabaseKey);

export async function testConnection() {
  // Simple query to verify we can reach the database.
  const { error } = await supabase.from("users").select("user_id").limit(1);
  if (error) throw error;
}

export default supabase;
