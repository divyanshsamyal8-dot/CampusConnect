import { pool } from '../config/db.js';
import { ensureProfile } from '../middleware/authMiddleware.js';

// Institutional roll number validation format: NNNNANANNN
const validateRollNumber = (roll) => /^(\d{4})([A-Z])(\d)([A-Z])(\d{3})$/.test(roll);

// College email domain validation: strictly @mietjammu.in
const validateCollegeEmail = (email) => {
  if (!email) return false;
  return email.toLowerCase().trim().endsWith('@mietjammu.in');
};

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

  // Check if roll number already exists in profiles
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
    const profile = req.profile || await ensureProfile(req.user);

    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    res.json({
      success: true,
      data: {
        id: profile.id,
        name: profile.full_name,
        rollNumber: profile.roll_number,
        avatarUrl: profile.avatar_url,
        role: profile.role || 'student',
        email: req.user.email,
        createdAt: profile.created_at,
      },
    });
  } catch (err) {
    console.error('Get profile error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to retrieve profile' });
  }
};

/**
 * Update current authenticated user's profile
 */
export const updateMyProfile = async (req, res) => {
  try {
    const { name, rollNumber, avatarUrl } = req.body;
    const userId = req.user.id;

    let updateFields = [];
    let values = [];
    let idx = 1;

    if (name && name.trim()) {
      updateFields.push(`full_name = $${idx++}`);
      values.push(name.trim());
    }

    if (rollNumber) {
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
      updateFields.push(`avatar_url = $${idx++}`);
      values.push(avatarUrl);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ success: false, message: 'No fields to update' });
    }

    values.push(userId);
    const query = `
      UPDATE public.profiles
      SET ${updateFields.join(', ')}, updated_at = NOW()
      WHERE id = $${idx}
      RETURNING id, full_name, roll_number, avatar_url, created_at, updated_at
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    const updated = result.rows[0];
    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        id: updated.id,
        name: updated.full_name,
        rollNumber: updated.roll_number,
        avatarUrl: updated.avatar_url,
        role: updated.role || 'student',
        email: req.user.email,
      },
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
