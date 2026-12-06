import { pool } from '../config/db.js';
import { ensureProfile } from '../middleware/authMiddleware.js';

export const getCommunities = async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const result = await pool.query(
      `SELECT 
         c.id,
         c.name,
         c.description,
         c.category,
         c.created_by AS "createdBy",
         c.created_at AS "createdAt",
         (SELECT COUNT(*)::int FROM public.community_members cm WHERE cm.community_id = c.id) AS "memberCount",
         CASE 
           WHEN $1::uuid IS NOT NULL AND EXISTS (
             SELECT 1 FROM public.community_members cm WHERE cm.community_id = c.id AND cm.user_id = $1::uuid
           ) THEN true
           ELSE false
         END AS "isJoined",
         CASE 
           WHEN $1::uuid IS NOT NULL AND c.created_by = $1::uuid THEN true
           ELSE false
         END AS "isOwner"
       FROM public.communities c
       ORDER BY c.created_at ASC`,
      [userId]
    );

    res.json({ success: true, count: result.rows.length, data: result.rows });
  } catch (err) {
    console.error('Error loading communities:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load communities' });
  }
};

export const createCommunity = async (req, res) => {
  try {
    const { name, description, category } = req.body;
    const userId = req.user.id;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Community name is required' });
    }

    const cleanName = name.trim();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const existing = await client.query('SELECT id FROM public.communities WHERE LOWER(name) = LOWER($1)', [
        cleanName,
      ]);
      if (existing.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, message: 'A community with this name already exists' });
      }

      const commRes = await client.query(
        `INSERT INTO public.communities (name, description, category, created_by)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, description, category, created_by AS "createdBy", created_at AS "createdAt"`,
        [cleanName, (description || '').trim(), (category || 'General').trim(), userId]
      );
      const comm = commRes.rows[0];

      await client.query(
        `INSERT INTO public.community_members (community_id, user_id, role)
         VALUES ($1, $2, 'owner')
         ON CONFLICT (community_id, user_id) DO NOTHING`,
        [comm.id, userId]
      );

      await client.query(
        `INSERT INTO public.community_messages (community_id, sender_id, sender_name, content)
         VALUES ($1, NULL, 'System', $2)`,
        [comm.id, `Welcome to ${cleanName}!`]
      );

      await client.query('COMMIT');
      res.status(201).json({
        success: true,
        data: { ...comm, memberCount: 1, isJoined: true, isOwner: true },
      });
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Error creating community:', err.message);
    res.status(500).json({ success: false, message: 'Failed to create community' });
  }
};

export const joinCommunity = async (req, res) => {
  try {
    const { name } = req.params;
    const userId = req.user.id;

    const commRes = await pool.query('SELECT id, name FROM public.communities WHERE name = $1', [name]);
    if (commRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    await pool.query(
      `INSERT INTO public.community_members (community_id, user_id, role)
       VALUES ($1, $2, 'member')
       ON CONFLICT (community_id, user_id) DO NOTHING`,
      [commRes.rows[0].id, userId]
    );

    res.json({ success: true, message: `Joined ${name}` });
  } catch (err) {
    console.error('Error joining community:', err.message);
    res.status(500).json({ success: false, message: 'Failed to join community' });
  }
};

export const leaveCommunity = async (req, res) => {
  try {
    const { name } = req.params;
    const userId = req.user.id;

    const commRes = await pool.query('SELECT id FROM public.communities WHERE name = $1', [name]);
    if (commRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    await pool.query(
      'DELETE FROM public.community_members WHERE community_id = $1 AND user_id = $2',
      [commRes.rows[0].id, userId]
    );

    res.json({ success: true, message: `Left ${name}` });
  } catch (err) {
    console.error('Error leaving community:', err.message);
    res.status(500).json({ success: false, message: 'Failed to leave community' });
  }
};

export const deleteCommunity = async (req, res) => {
  try {
    const { name } = req.params;
    const userId = req.user.id;

    const result = await pool.query(
      'DELETE FROM public.communities WHERE name = $1 AND created_by = $2 RETURNING id',
      [name, userId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this community' });
    }

    res.json({ success: true, message: `Deleted ${name}` });
  } catch (err) {
    console.error('Error deleting community:', err.message);
    res.status(500).json({ success: false, message: 'Failed to delete community' });
  }
};

export const getCommunityMembers = async (req, res) => {
  try {
    const { name } = req.params;
    const userId = req.user.id;

    const commRes = await pool.query('SELECT id FROM public.communities WHERE name = $1', [name]);
    if (commRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }
    const commId = commRes.rows[0].id;

    const memberCheck = await pool.query(
      'SELECT 1 FROM public.community_members WHERE community_id = $1 AND user_id = $2',
      [commId, userId]
    );
    if (memberCheck.rows.length === 0) {
      return res.status(403).json({ success: false, message: 'Join this community to view its members.' });
    }

    const membersRes = await pool.query(
      `SELECT 
         p.id,
         p.full_name AS name,
         p.roll_number AS "rollNumber",
         p.avatar_url AS "avatarUrl",
         cm.role,
         cm.joined_at AS "joinedAt"
       FROM public.community_members cm
       JOIN public.profiles p ON p.id = cm.user_id
       WHERE cm.community_id = $1
       ORDER BY cm.role DESC, p.full_name ASC`,
      [commId]
    );

    res.json({ success: true, data: membersRes.rows });
  } catch (err) {
    console.error('Error fetching community members:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load community members' });
  }
};

export const getCommunityMessages = async (req, res) => {
  try {
    const { name } = req.params;
    const userId = req.user.id;

    const commRes = await pool.query('SELECT id FROM public.communities WHERE name = $1', [name]);
    if (commRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }
    const commId = commRes.rows[0].id;

    const memberCheck = await pool.query(
      'SELECT 1 FROM public.community_members WHERE community_id = $1 AND user_id = $2',
      [commId, userId]
    );
    if (memberCheck.rows.length === 0) {
      return res.status(403).json({ success: false, message: 'Join this community to view messages.' });
    }

    const msgRes = await pool.query(
      `SELECT 
         cm.id,
         COALESCE(cm.sender_id, cm.user_id) AS "senderId",
         COALESCE(p.full_name, cm.sender_name, 'Student') AS sender,
         COALESCE(p.roll_number, '') AS "senderRoll",
         p.avatar_url AS "senderAvatarUrl",
         cm.content AS msg,
         cm.created_at AS "createdAt"
       FROM public.community_messages cm
       LEFT JOIN public.profiles p ON p.id = COALESCE(cm.sender_id, cm.user_id)
       WHERE cm.community_id = $1
       ORDER BY cm.created_at ASC`,
      [commId]
    );

    const formatted = msgRes.rows.map((r) => ({
      ...r,
      time: new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }));

    res.json({ success: true, data: formatted });
  } catch (err) {
    console.error('Error loading community messages:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load community messages' });
  }
};

export const sendCommunityMessage = async (req, res) => {
  try {
    const { name } = req.params;
    const { msg } = req.body;
    const userId = req.user.id;
    const profile = req.profile || (await ensureProfile(req.user));
    const senderName = profile?.full_name || 'Student';

    if (!msg || !msg.trim()) {
      return res.status(400).json({ success: false, message: 'Message text is required' });
    }

    const commRes = await pool.query('SELECT id FROM public.communities WHERE name = $1', [name]);
    if (commRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Community not found' });
    }

    const commId = commRes.rows[0].id;

    // Enforce existing community membership strictly
    const memberCheck = await pool.query(
      'SELECT 1 FROM public.community_members WHERE community_id = $1 AND user_id = $2',
      [commId, userId]
    );
    if (memberCheck.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'You must join this community before sending messages.',
      });
    }

    const inserted = await pool.query(
      `INSERT INTO public.community_messages (community_id, user_id, sender_id, sender_name, content)
       VALUES ($1, $2, $2, $3, $4)
       RETURNING id, COALESCE(sender_id, user_id) AS "senderId", sender_name AS sender, content AS msg, created_at AS "createdAt"`,
      [commId, userId, senderName, msg.trim()]
    );

    const row = inserted.rows[0];
    res.status(201).json({
      success: true,
      data: {
        ...row,
        senderRoll: profile?.roll_number || '',
        senderAvatarUrl: profile?.avatar_url || null,
        time: new Date(row.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    });
  } catch (err) {
    console.error('Error sending community message:', err.message);
    res.status(500).json({ success: false, message: 'Failed to send community message' });
  }
};
