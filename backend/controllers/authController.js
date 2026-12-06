import { pool } from '../config/db.js';
import { ensureProfile } from '../middleware/authMiddleware.js';

// Institutional roll number validation format: NNNNANANNN
const validateRollNumber = (roll) => /^(\d{4})([A-Z])(\d)([A-Z])(\d{3})$/.test(roll);

// College email domain validation: strictly @mietjammu.in
const validateCollegeEmail = (email) => {
  if (!email) return false;
  return email.toLowerCase().trim().endsWith('@mietjammu.in');
};

function formatProfile(profile, email = null) {
  return {
    id: profile.id,
    name: profile.full_name,
    rollNumber: profile.roll_number,
    avatarUrl: profile.avatar_url || null,
    role: profile.role || 'student',
    bio: profile.bio || '',
    department: profile.department || '',
    yearOfStudy: profile.year_of_study || '',
    lastSeenAt: profile.last_seen_at || null,
    ...(email ? { email } : {}),
    createdAt: profile.created_at,
  };
}

/**
 * Validate registration input before Supabase signup
 */
export const validateRegistration = async (req, res) => {
  const { email, rollNumber, fullName } = req.body;

  if (!email || !validateCollegeEmail(email)) {
    return res.status(400).json({
      success: false,
      message: 'Only official college emails ending in @mietjammu.in are permitted.',
    });
  }

  const roll = (rollNumber || '').trim().toUpperCase();
  if (!roll || !validateRollNumber(roll)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid Roll Number format. Expected format: NNNNANANNN (e.g., 2025A7R025).',
    });
  }

  if (!fullName || fullName.trim().length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Full name is required (minimum 2 characters).',
    });
  }

  try {
    const existing = await pool.query(
      'SELECT id FROM public.profiles WHERE roll_number = $1',
      [roll]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Roll number ${roll} is already registered to another account.`,
      });
    }

    return res.json({
      success: true,
      message: 'Validation successful.',
    });
  } catch (err) {
    console.error('Validation error:', err.message);
    return res.status(500).json({ success: false, message: 'Server error during validation.' });
  }
};

/**
 * Get current authenticated user's profile
 */
export const getMyProfile = async (req, res) => {
  try {
    const profile = req.profile || (await ensureProfile(req.user));

    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    res.json({
      success: true,
      data: formatProfile(profile, req.user.email),
    });
  } catch (err) {
    console.error('Get profile error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to retrieve profile' });
  }
};

/**
 * Update current authenticated user's profile (including profile picture URL or removal)
 */
export const updateMyProfile = async (req, res) => {
  try {
    const { name, rollNumber, avatarUrl, bio, department, yearOfStudy } = req.body;
    const userId = req.user.id;

    const updateFields = [];
    const values = [];
    let idx = 1;

    if (name !== undefined && name.trim()) {
      updateFields.push(`full_name = $${idx++}`);
      values.push(name.trim());
    }

    if (rollNumber !== undefined && rollNumber !== '') {
      const roll = rollNumber.trim().toUpperCase();
      if (!validateRollNumber(roll)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid roll number format. Format must be NNNNANANNN.',
        });
      }
      updateFields.push(`roll_number = $${idx++}`);
      values.push(roll);
    }

    if (avatarUrl !== undefined) {
      if (avatarUrl !== null && avatarUrl !== '') {
        const cleanUrl = String(avatarUrl).trim();
        if (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('http://')) {
          return res.status(400).json({
            success: false,
            message: 'Invalid avatar URL.',
          });
        }
        updateFields.push(`avatar_url = $${idx++}`);
        values.push(cleanUrl);
      } else {
        updateFields.push(`avatar_url = $${idx++}`);
        values.push(null);
      }
    }

    if (bio !== undefined) {
      updateFields.push(`bio = $${idx++}`);
      values.push(String(bio).trim().slice(0, 400));
    }

    if (department !== undefined) {
      updateFields.push(`department = $${idx++}`);
      values.push(String(department).trim().slice(0, 120));
    }

    if (yearOfStudy !== undefined) {
      updateFields.push(`year_of_study = $${idx++}`);
      values.push(String(yearOfStudy).trim().slice(0, 60));
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ success: false, message: 'No fields to update' });
    }

    values.push(userId);
    const query = `
      UPDATE public.profiles
      SET ${updateFields.join(', ')}, updated_at = NOW()
      WHERE id = $${idx}
      RETURNING id, full_name, roll_number, avatar_url, role, bio, department, year_of_study, last_seen_at, created_at, updated_at
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: formatProfile(result.rows[0], req.user.email),
    });
  } catch (err) {
    console.error('Update profile error:', err.message);
    if (err.code === '23505') {
      return res.status(400).json({
        success: false,
        message: 'This roll number is already in use by another student.',
      });
    }
    res.status(500).json({ success: false, message: 'Failed to update profile' });
  }
};

/**
 * Search students/users by name or roll number (for starting DMs & adding friends)
 */
export const searchUsers = async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const limit = Math.min(parseInt(req.query.limit || '20', 10) || 20, 50);
    const currentUserId = req.user.id;

    let query = `
      SELECT id, full_name, roll_number, avatar_url, role, bio, department, year_of_study, last_seen_at, created_at
      FROM public.profiles
      WHERE id <> $1
    `;
    const params = [currentUserId];

    if (q) {
      query += ` AND (full_name ILIKE $2 OR roll_number ILIKE $2 OR COALESCE(department, '') ILIKE $2)`;
      params.push(`%${q}%`);
      query += ` ORDER BY full_name ASC LIMIT $3`;
      params.push(limit);
    } else {
      query += ` ORDER BY last_seen_at DESC NULLS LAST, full_name ASC LIMIT $2`;
      params.push(limit);
    }

    const result = await pool.query(query, params);
    res.json({
      success: true,
      data: result.rows.map((row) => formatProfile(row)),
    });
  } catch (err) {
    console.error('Search users error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to search students' });
  }
};
