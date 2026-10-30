import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const rawUrl = process.env.SUPABASE_URL;
const parsedUrl = new URL(rawUrl);
const cleanBaseUrl = `${parsedUrl.protocol}//${parsedUrl.host}`;
const anonKey = process.env.SUPABASE_ANON_KEY;

console.log('Testing with cleanBaseUrl:', cleanBaseUrl);

const supabase = createClient(cleanBaseUrl, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function run() {
  const testEmail = `student_${Date.now()}@mietjammu.in`;
  const testPassword = 'Password@12345';
  const { data, error } = await supabase.auth.signUp({
    email: testEmail,
    password: testPassword,
    options: {
      data: {
        full_name: 'Test Student',
        roll_number: '2025A7R101',
      },
    },
  });

  if (error) {
    console.error('Signup error:', error.message);
  } else {
    console.log('✓ Successfully signed up user with Supabase Auth!');
    console.log('User ID:', data.user?.id);
    console.log('Email:', data.user?.email);
    console.log('Metadata:', data.user?.user_metadata);
  }
}

run();
