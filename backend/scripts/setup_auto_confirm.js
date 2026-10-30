import { pool } from '../config/db.js';

async function setup() {
  try {
    // 1. Confirm any existing users
    await pool.query('UPDATE auth.users SET email_confirmed_at = NOW() WHERE email_confirmed_at IS NULL;');

    // 2. Install trigger to auto-confirm new registrations
    await pool.query(`
      CREATE OR REPLACE FUNCTION public.auto_confirm_user()
      RETURNS trigger AS $$
      BEGIN
        NEW.email_confirmed_at = COALESCE(NEW.email_confirmed_at, NOW());
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;
    `);

    await pool.query(`
      DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
      CREATE TRIGGER on_auth_user_created
        BEFORE INSERT ON auth.users
        FOR EACH ROW
        EXECUTE FUNCTION public.auto_confirm_user();
    `);

    console.log('✓ Auto-confirm trigger installed successfully!');
  } catch (err) {
    console.error('Trigger setup note:', err.message);
  } finally {
    await pool.end();
  }
}

setup();
