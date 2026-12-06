import { supabase } from '../config/supabase.js';
import { pool } from '../config/db.js';

/**
 * Ensures a user has a corresponding row in public.profiles.
 * If not, provisions one from auth user metadata.
 */
export async function ensureProfile(user) {
  try {
    const existing = await pool.query(
      `SELECT id, full_name, roll_number, avatar_url, role, bio, department, year_of_study, last_seen_at, created_at
       FROM public.profiles WHERE id = $1`,
      [user.id]
    );

    if (existing.rows.length > 0) {
      // Auto-elevate campusconnect@mietjammu.in if not already admin
      if (user.email === 'campusconnect@mietjammu.in' && existing.rows[0].role !== 'admin') {
        const updated = await pool.query(
          `UPDATE public.profiles SET role = 'admin', last_seen_at = NOW() WHERE id = $1
           RETURNING id, full_name, roll_number, avatar_url, role, bio, department, year_of_study, last_seen_at, created_at`,
          [user.id]
        );
        return updated.rows[0];
      }
      // Update last_seen_at asynchronously (non-blocking)
      pool.query('UPDATE public.profiles SET last_seen_at = NOW() WHERE id = $1', [user.id]).catch(() => {});
      return existing.rows[0];
    }

    const metadata = user.user_metadata || {};
    const fullName = metadata.full_name || metadata.name || user.email?.split('@')[0] || 'Student';
    let rollNumber = (metadata.roll_number || '').trim().toUpperCase();
    const rollPattern = /^[0-9]{4}[A-Z][0-9][A-Z][0-9]{3}$/;

    if (!rollPattern.test(rollNumber)) {
      const randomSuffix = Math.floor(100 + Math.random() * 900);
      rollNumber = `2025A7R${randomSuffix}`;
    }

    const assignedRole = user.email === 'campusconnect@mietjammu.in' ? 'admin' : 'student';

    const inserted = await pool.query(
      `INSERT INTO public.profiles (id, full_name, roll_number, avatar_url, role, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (id) DO UPDATE SET updated_at = NOW(), last_seen_at = NOW()
       RETURNING id, full_name, roll_number, avatar_url, role, bio, department, year_of_study, last_seen_at, created_at`,
      [user.id, fullName, rollNumber, metadata.avatar_url || null, assignedRole]
    );

    return inserted.rows[0];
  } catch (err) {
    console.error('Error ensuring profile for user:', user.id, err.message);
    try {
      const fallback = await pool.query(
        'SELECT id, full_name, roll_number, avatar_url, role, created_at FROM public.profiles WHERE id = $1',
        [user.id]
      );
      if (fallback.rows.length > 0) return fallback.rows[0];
    } catch (_) {
      // Ignore secondary fallback error
    }
    return null;
  }
}

/**
 * Enforces authenticated Supabase session on protected routes.
 */
export const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication token is required',
      });
    }

    const token = authHeader.split(' ')[1];

    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired authentication token',
      });
    }

    req.accessToken = token;
    req.user = data.user;
    req.profile = await ensureProfile(data.user);
    next();
  } catch (error) {
    console.error('Authentication error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Authentication could not be verified',
    });
  }
};

/**
 * Optional authentication: attaches req.user and req.profile if valid token is provided.
 */
export const optionalAuthenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const { data } = await supabase.auth.getUser(token);
      if (data?.user) {
        req.accessToken = token;
        req.user = data.user;
        req.profile = await ensureProfile(data.user);
      }
    }
  } catch (err) {
    // Non-blocking for optional auth
  }
  next();
};

/**
 * Enforces admin role. Must be placed after authenticateUser.
 */
export const requireAdmin = async (req, res, next) => {
  if (!req.user || !req.profile || req.profile.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: Administrator privileges required.',
    });
  }
  next();
};
