import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://kxubesnizgslhsesbefs.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_VURa9UlKlucTg1wdJbyB8A_IXlGua7F';

let cleanUrl = supabaseUrl;
try {
  cleanUrl = new URL(supabaseUrl).origin;
} catch (e) {
  // Use raw if URL parsing fails
}

export const supabase = createClient(cleanUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  },
});