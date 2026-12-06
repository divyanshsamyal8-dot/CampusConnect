import { pool } from '../config/db.js';

const validateRoll = (roll) => /^(\d{4})([A-Z])(\d)([A-Z])(\d{3})$/.test(roll);
const isUuid = (val) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(val || ''));

/**
 * Get authenticated user's friends, incoming requests, and outgoing requests
 */
export const getFriends = async (req, res) => {
  try {
    const userId = req.user.id;

    const friendsRes = await pool.query(
      `SELECT 
         f.id AS friendship_id,
         f.updated_at AS connected_at,
         p.id,
         p.full_name AS name,
         p.roll_number AS "rollNumber",
         p.avatar_url AS "avatarUrl",
         COALESCE(p.department, '') AS department,
         COALESCE(p.year_of_study, '') AS "yearOfStudy",
         p.last_seen_at AS "lastSeenAt"
       FROM public.friendships f
       JOIN public.profiles p 
         ON p.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
       WHERE (f.requester_id = $1 OR f.addressee_id = $1)
         AND f.status = 'accepted'
       ORDER BY p.full_name ASC`,
      [userId]
    );

    const incomingRes = await pool.query(
      `SELECT 
         f.id,
         f.status,
         f.created_at AS timestamp,
         p.id AS "fromId",
         p.full_name AS "fromName",
         p.roll_number AS "from",
         p.avatar_url AS "fromAvatarUrl",
         COALESCE(p.department, '') AS "fromDepartment"
       FROM public.friendships f
       JOIN public.profiles p ON p.id = f.requester_id
       WHERE f.addressee_id = $1 AND f.status = 'pending'
       ORDER BY f.created_at DESC`,
      [userId]
    );

    const outgoingRes = await pool.query(
      `SELECT 
         f.id,
         f.status,
         f.created_at AS timestamp,
         p.id AS "toId",
         p.full_name AS "toName",
         p.roll_number AS "to",
         p.avatar_url AS "toAvatarUrl"
       FROM public.friendships f
       JOIN public.profiles p ON p.id = f.addressee_id
       WHERE f.requester_id = $1 AND f.status = 'pending'
       ORDER BY f.created_at DESC`,
      [userId]
    );

    res.json({
      success: true,
      data: {
        friends: friendsRes.rows,
        pendingRequests: incomingRes.rows,
        outgoingRequests: outgoingRes.rows,
      },
    });
  } catch (err) {
    console.error('Error loading friends:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load friends' });
  }
};

/**
 * Send a friend request by roll number or targetUserId
 */
export const sendFriendRequest = async (req, res) => {
  try {
    const requesterId = req.user.id;
    const { to, targetUserId } = req.body;

    let targetRes;
    if (targetUserId && isUuid(targetUserId)) {
      targetRes = await pool.query(
        'SELECT id, full_name, roll_number, avatar_url FROM public.profiles WHERE id = $1',
        [targetUserId]
      );
    } else if (to) {
      const roll = String(to).trim().toUpperCase();
      if (!validateRoll(roll)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid roll number format. Expected format: NNNNANANNN (e.g. 2025A7R025)',
        });
      }
      targetRes = await pool.query(
        'SELECT id, full_name, roll_number, avatar_url FROM public.profiles WHERE roll_number = $1',
        [roll]
      );
    } else {
      return res.status(400).json({ success: false, message: 'Recipient roll number or user ID is required' });
    }

    if (targetRes.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No student account found with that roll number.',
      });
    }

    const addressee = targetRes.rows[0];
    if (addressee.id === requesterId) {
      return res.status(400).json({
        success: false,
        message: "You can't send a friend request to yourself!",
      });
    }

    // Check existing relationship in either direction
    const existing = await pool.query(
      `SELECT id, requester_id, addressee_id, status
       FROM public.friendships
       WHERE (requester_id = $1 AND addressee_id = $2)
          OR (requester_id = $2 AND addressee_id = $1)`,
      [requesterId, addressee.id]
    );

    if (existing.rows.length > 0) {
      const rel = existing.rows[0];
      if (rel.status === 'accepted') {
        return res.status(400).json({ success: false, message: 'You are already friends!' });
      }
      if (rel.status === 'pending') {
        if (rel.requester_id === requesterId) {
          return res.status(400).json({ success: false, message: 'Friend request already sent!' });
        }
        // Reverse pending request exists -> accept it mutually
        const accepted = await pool.query(
          `UPDATE public.friendships SET status = 'accepted', updated_at = NOW()
           WHERE id = $1 RETURNING id, status, updated_at`,
          [rel.id]
        );
        return res.status(200).json({
          success: true,
          autoAccepted: true,
          message: `You and ${addressee.full_name} are now friends!`,
          data: {
            id: accepted.rows[0].id,
            status: 'accepted',
            friend: {
              id: addressee.id,
              name: addressee.full_name,
              rollNumber: addressee.roll_number,
              avatarUrl: addressee.avatar_url,
            },
          },
        });
      }
      // Previously declined -> allow re-requesting cleanly
      const updated = await pool.query(
        `UPDATE public.friendships
         SET requester_id = $1, addressee_id = $2, status = 'pending', updated_at = NOW()
         WHERE id = $3
         RETURNING id, status, created_at`,
        [requesterId, addressee.id, rel.id]
      );
      return res.status(201).json({
        success: true,
        message: `Friend request sent to ${addressee.full_name}`,
        data: {
          id: updated.rows[0].id,
          toId: addressee.id,
          to: addressee.roll_number,
          toName: addressee.full_name,
          status: 'pending',
          timestamp: updated.rows[0].created_at,
        },
      });
    }

    const inserted = await pool.query(
      `INSERT INTO public.friendships (requester_id, addressee_id, status)
       VALUES ($1, $2, 'pending')
       RETURNING id, status, created_at`,
      [requesterId, addressee.id]
    );

    res.status(201).json({
      success: true,
      message: `Friend request sent to ${addressee.full_name}`,
      data: {
        id: inserted.rows[0].id,
        toId: addressee.id,
        to: addressee.roll_number,
        toName: addressee.full_name,
        status: 'pending',
        timestamp: inserted.rows[0].created_at,
      },
    });
  } catch (err) {
    console.error('Error sending friend request:', err.message);
    res.status(500).json({ success: false, message: 'Failed to send friend request' });
  }
};

/**
 * Accept an incoming friend request (recipient only)
 */
export const acceptFriendRequest = async (req, res) => {
  try {
    const userId = req.user.id;
    const { requestId } = req.body;

    if (!requestId || !isUuid(requestId)) {
      return res.status(400).json({ success: false, message: 'Valid requestId is required' });
    }

    const result = await pool.query(
      `UPDATE public.friendships
       SET status = 'accepted', updated_at = NOW()
       WHERE id = $1 AND addressee_id = $2 AND status = 'pending'
       RETURNING id, requester_id`,
      [requestId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Pending friend request not found or unauthorized',
      });
    }

    res.json({
      success: true,
      message: 'Friend request accepted.',
      data: result.rows[0],
    });
  } catch (err) {
    console.error('Error accepting friend request:', err.message);
    res.status(500).json({ success: false, message: 'Failed to accept friend request' });
  }
};

/**
 * Decline or cancel a friend request
 */
export const declineFriendRequest = async (req, res) => {
  try {
    const userId = req.user.id;
    const { requestId } = req.body;

    if (!requestId || !isUuid(requestId)) {
      return res.status(400).json({ success: false, message: 'Valid requestId is required' });
    }

    const result = await pool.query(
      `DELETE FROM public.friendships
       WHERE id = $1 AND (addressee_id = $2 OR requester_id = $2)
       RETURNING id`,
      [requestId, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Friend request not found' });
    }

    res.json({
      success: true,
      message: 'Friend request declined.',
    });
  } catch (err) {
    console.error('Error declining friend request:', err.message);
    res.status(500).json({ success: false, message: 'Failed to decline friend request' });
  }
};

/**
 * Remove a friend (by rollNumber or userId)
 */
export const removeFriend = async (req, res) => {
  try {
    const userId = req.user.id;
    const { identifier } = req.params;

    let targetId = null;
    if (isUuid(identifier)) {
      targetId = identifier;
    } else {
      const prof = await pool.query(
        'SELECT id FROM public.profiles WHERE roll_number = $1',
        [String(identifier).trim().toUpperCase()]
      );
      if (prof.rows.length > 0) targetId = prof.rows[0].id;
    }

    if (!targetId) {
      return res.status(404).json({ success: false, message: 'Friend not found' });
    }

    await pool.query(
      `DELETE FROM public.friendships
       WHERE (requester_id = $1 AND addressee_id = $2)
          OR (requester_id = $2 AND addressee_id = $1)`,
      [userId, targetId]
    );

    res.json({
      success: true,
      message: 'Friend removed.',
    });
  } catch (err) {
    console.error('Error removing friend:', err.message);
    res.status(500).json({ success: false, message: 'Failed to remove friend' });
  }
};
