import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

if (!config.supabaseUrl || !config.supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

let baseUrl = config.supabaseUrl;
try {
  const parsed = new URL(config.supabaseUrl);
  baseUrl = parsed.origin;
} catch (e) {
  // Use raw if URL parsing fails
}

export const supabase = createClient(
  baseUrl,
  config.supabaseAnonKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);