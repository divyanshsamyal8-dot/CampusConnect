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

/**
 * Creates a user-scoped Supabase client using the caller's Bearer JWT
 * so Supabase Storage / RLS enforces per-user policies without exposing service keys.
 */
export function createUserSupabaseClient(accessToken) {
  return createClient(baseUrl, config.supabaseAnonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: accessToken
      ? {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      : undefined,
  });
}
