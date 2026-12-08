import { createClient } from "@supabase/supabase-js";

// These two names match the settings in your .env.local file.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as string;

export const supabaseAuth = createClient(supabaseUrl, supabaseKey);
