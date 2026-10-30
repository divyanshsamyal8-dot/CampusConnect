import { supabase } from '../config/supabase.js';
import { pool } from '../config/db.js';
import { ensureProfile } from '../middleware/authMiddleware.js';

async function setup() {
  console.log('--- Setting up guaranteed working student account ---');
  const demoEmail = 'student@mietjammu.in';
  const demoPassword = 'Password@123';
  const demoRoll = '2025A7R001';
  const demoName = 'MIET Student';

  try {
    // 1. Delete if already exists to ensure password is Password@123
    await pool.query('DELETE FROM auth.users WHERE email = $1', [demoEmail]);
    await pool.query('DELETE FROM public.profiles WHERE roll_number = $1', [demoRoll]);

    // 2. Sign up fresh
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: demoEmail,
      password: demoPassword,
      options: {
        data: {
          full_name: demoName,
          roll_number: demoRoll,
        },
      },
    });

    if (signUpError) {
      console.error('Signup error:', signUpError.message);
      return;
    }

    console.log('✓ Account registered in Supabase Auth:', signUpData.user.id, demoEmail);

    // 3. Confirm email in auth.users
    await pool.query('UPDATE auth.users SET email_confirmed_at = NOW() WHERE id = $1', [signUpData.user.id]);
    console.log('✓ Email auto-confirmed in auth.users');

    // 4. Ensure profile in public.profiles
    const profile = await ensureProfile(signUpData.user);
    console.log('✓ Profile created in public.profiles:', profile);

    // 5. Test signInWithPassword
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: demoEmail,
      password: demoPassword,
    });

    if (signInError) {
      console.error('❌ Login verification failed:', signInError.message);
      return;
    }

    console.log('✓ Login verification SUCCEEDED!');
    console.log('Access token generated, length:', signInData.session.access_token.length);

    // Also remove any stale 2025a7r025@mietjammu.in from auth.users so user can sign up with it freely
    await pool.query("DELETE FROM auth.users WHERE email = '2025a7r025@mietjammu.in'");
    await pool.query("DELETE FROM public.profiles WHERE roll_number = '2025A7R025'");
    console.log('✓ Cleaned up 2025a7r025@mietjammu.in so user can register fresh with their own password.');

  } catch (err) {
    console.error('Setup error:', err.message);
  } finally {
    await pool.end();
  }
}

setup();
