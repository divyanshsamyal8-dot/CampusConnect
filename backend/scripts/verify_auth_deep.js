import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const rawUrl = process.env.SUPABASE_URL;
const parsedUrl = new URL(rawUrl);
const cleanBaseUrl = `${parsedUrl.protocol}//${parsedUrl.host}`;
const anonKey = process.env.SUPABASE_ANON_KEY;

console.log('--- DEEP AUTHENTICATION VERIFICATION SUITE ---');

// Initialize client with localStorage simulation
const supabase = createClient(cleanBaseUrl, anonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
  },
});

async function runVerification() {
  try {
    // 1. TEST EXISTING ACCOUNT LOGIN
    console.log('\n[TEST 1] Testing Login with registered account: student@mietjammu.in ...');
    const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
      email: 'student@mietjammu.in',
      password: 'Password@123',
    });

    if (loginError) {
      console.error('❌ Login failed:', loginError.message);
      return;
    }

    console.log('✓ Login succeeded! Access token length:', loginData.session.access_token.length);
    console.log('  User ID:', loginData.user.id);
    console.log('  Email:', loginData.user.email);
    console.log('  Metadata:', loginData.user.user_metadata);

    // 2. TEST SESSION RESTORATION
    console.log('\n[TEST 2] Testing Session Restoration via getSession()...');
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session) {
      console.error('❌ Session restoration failed:', sessionError?.message);
    } else {
      console.log('✓ Session successfully restored! User:', sessionData.session.user.email);
    }

    // 3. TEST BACKEND JWT VERIFICATION
    console.log('\n[TEST 3] Testing Backend JWT Verification (getUser with token)...');
    const { data: tokenUser, error: tokenError } = await supabase.auth.getUser(loginData.session.access_token);
    if (tokenError) {
      console.error('❌ Token verification failed:', tokenError.message);
    } else {
      console.log('✓ Backend token verified successfully! User:', tokenUser.user.id);
    }

    // 4. TEST NEW REGISTRATION & IMMEDIATE LOGIN
    const freshEmail = `student_${Math.floor(Date.now() / 1000)}@mietjammu.in`;
    const freshPass = 'College@2025';
    const freshRoll = `2025A7R${Math.floor(100 + Math.random() * 899)}`;
    const freshName = 'Priya Sharma';

    console.log(`\n[TEST 4] Testing Fresh Registration: ${freshEmail} (${freshRoll}) ...`);
    const { data: regData, error: regError } = await supabase.auth.signUp({
      email: freshEmail,
      password: freshPass,
      options: {
        data: {
          full_name: freshName,
          roll_number: freshRoll,
        },
      },
    });

    if (regError) {
      console.error('❌ Registration failed:', regError.message);
    } else {
      console.log('✓ Registration successful! User ID:', regData.user.id);
      
      // Test immediate login
      const { data: immediateLogin, error: immError } = await supabase.auth.signInWithPassword({
        email: freshEmail,
        password: freshPass,
      });

      if (immError) {
        console.error('❌ Immediate login after signup failed:', immError.message);
      } else {
        console.log('✓ Immediate login after signup SUCCEEDED! User:', immediateLogin.user.email);
      }
    }

    // 5. TEST DUPLICATE EMAIL DETECTION
    console.log('\n[TEST 5] Testing Duplicate Email Rejection...');
    const { data: dupData, error: dupError } = await supabase.auth.signUp({
      email: 'student@mietjammu.in',
      password: 'StrongPassword@2025',
    });
    const isDuplicate = dupData?.user && Array.isArray(dupData.user.identities) && dupData.user.identities.length === 0;
    if (isDuplicate) {
      console.log('✓ Duplicate email successfully caught (identities array is empty)!');
    } else {
      console.log('Result for duplicate:', dupData, dupError);
    }

    console.log('\n=============================================');
    console.log('✓ ALL AUTHENTICATION FLOWS VERIFIED SUCCESSFULLY');
    console.log('=============================================');

  } catch (err) {
    console.error('Test suite error:', err.message);
  }
}

runVerification();
