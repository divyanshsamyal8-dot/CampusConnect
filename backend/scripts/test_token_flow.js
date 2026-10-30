import { supabase } from '../config/supabase.js';

async function testToken() {
  console.log('1. Signing in...');
  const { data: signinData, error: signinError } = await supabase.auth.signInWithPassword({
    email: 'student_1793379158042@mietjammu.in',
    password: 'Password@12345'
  });

  if (signinError) {
    console.error('Sign in failed:', signinError.message);
    return;
  }

  console.log('✓ Sign in succeeded! Got session.');
  const token = signinData.session?.access_token;
  console.log('Token length:', token?.length);
  console.log('Token starts with:', token?.slice(0, 15));

  console.log('2. Verifying token with supabase.auth.getUser(token)...');
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError) {
    console.error('❌ Token verification failed:', userError.message);
  } else {
    console.log('✓ Token verified successfully! User ID:', userData.user?.id);
  }
}

testToken();
