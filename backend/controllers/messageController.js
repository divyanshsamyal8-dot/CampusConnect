import { pool } from '../config/db.js';
import { createUserSupabaseClient } from '../config/supabase.js';

const isUuid = (val) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(val || ''));

function makeDirectPairKey(userIdA, userIdB) {
  return [String(userIdA), String(userIdB)].sort().join(':');
}

function sanitizeAttachments(rawAttachments, conversationId, senderId) {
  if (!Array.isArray(rawAttachments)) return [];
  const expectedPrefix = `${conversationId}/${senderId}/`;
  const clean = [];

  for (const att of rawAttachments.slice(0, 5)) {
    if (!att || typeof att.storagePath !== 'string') continue;
    const storagePath = att.storagePath.trim();
    // Enforce strict folder ownership: <conversationId>/<senderId>/<filename>
    if (!storagePath.startsWith(expectedPrefix) || storagePath.includes('..')) {
      continue;
    }
    clean.push({
      storageBucket: 'dm-attachments',
      storagePath,
      fileName: typeof att.fileName === 'string' ? att.fileName.trim().slice(0, 160) : 'attachment',
      mimeType: typeof att.mimeType === 'string' ? att.mimeType : 'image/jpeg',
      fileSize: Number(att.fileSize) || 0,
    });
  }

  return clean;
}

async function signAttachmentPaths(accessToken, paths) {
  const uniquePaths = [...new Set(paths.filter(Boolean))];
  if (!uniquePaths.length || !accessToken) return {};

  try {
    const userSupabase = createUserSupabaseClient(accessToken);
    const { data, error } = await userSupabase.storage
      .from('dm-attachments')
      .createSignedUrls(uniquePaths, 3600);

    if (error || !Array.isArray(data)) {
      return {};
    }

    const map = {};
    for (const item of data) {
      if (item?.path && item?.signedUrl) {
        map[item.path] = item.signedUrl;
      }
    }
    return map;
  } catch (err) {
    console.warn('Could not sign DM attachment URLs:', err.message);
    return {};
  }
}

async function isParticipant(conversationId, userId) {
  const res = await pool.query(
    'SELECT 1 FROM public.conversation_participants WHERE conversation_id = $1 AND user_id = $2',
    [conversationId, userId]
  );
  return res.rows.length > 0;
}

async function findOrCreateDirectConversation(userId, recipientId) {
  const pairKey = makeDirectPairKey(userId, recipientId);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const convRes = await client.query(
      `INSERT INTO public.conversations (is_direct, direct_pair_key)
       VALUES (true, $1)
       ON CONFLICT (direct_pair_key)
       DO UPDATE SET updated_at = NOW()
       RETURNING id, is_direct, last_message_at, last_message_preview, last_message_sender_id, created_at, updated_at`,
      [pairKey]
    );

    const conversation = convRes.rows[0];

    await client.query(
      `INSERT INTO public.conversation_participants (conversation_id, user_id)
       VALUES ($1, $2), ($1, $3)
       ON CONFLICT (conversation_id, user_id) DO NOTHING`,
      [conversation.id, userId, recipientId]
    );

    await client.query('COMMIT');
    return conversation;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

function formatMessageRow(row, signedUrlMap = {}, otherLastReadAt = null, currentUserId = null) {
  const rawAttachments = Array.isArray(row.attachments) ? row.attachments : [];
  const attachments = rawAttachments.map((att) => ({
    ...att,
    signedUrl: signedUrlMap[att.storagePath] || null,
  }));

  const isSentByMe = currentUserId ? row.sender_id === currentUserId : false;
  const isRead =
    isSentByMe && otherLastReadAt
      ? new Date(otherLastReadAt).getTime() >= new Date(row.created_at).getTime()
      : false;

  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    senderName: row.sender_name || 'Student',
    senderRoll: row.sender_roll || '',
    senderAvatarUrl: row.sender_avatar_url || null,
    content: row.content || '',
    attachments,
    createdAt: row.created_at,
    isRead,
  };
}

/**
 * List all conversations for the authenticated user with contact details & unread count
 */
export const getConversations = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await pool.query(
      `SELECT 
         c.id,
         c.is_direct AS "isDirect",
         c.last_message_at AS "lastMessageAt",
         c.last_message_preview AS "lastMessagePreview",
         c.last_message_sender_id AS "lastMessageSenderId",
         c.created_at AS "createdAt",
         c.updated_at AS "updatedAt",
         cp_me.last_read_at AS "myLastReadAt",
         cp_other.last_read_at AS "otherLastReadAt",
         p.id AS "participantId",
         p.full_name AS "participantName",
         p.roll_number AS "participantRoll",
         p.avatar_url AS "participantAvatarUrl",
         COALESCE(p.department, '') AS "participantDepartment",
         p.last_seen_at AS "participantLastSeenAt",
         (
           SELECT COUNT(*)::int
           FROM public.messages m
           WHERE m.conversation_id = c.id
             AND m.sender_id <> $1
             AND m.created_at > cp_me.last_read_at
         ) AS "unreadCount"
       FROM public.conversations c
       JOIN public.conversation_participants cp_me
         ON cp_me.conversation_id = c.id AND cp_me.user_id = $1
       JOIN public.conversation_participants cp_other
         ON cp_other.conversation_id = c.id AND cp_other.user_id <> $1
       JOIN public.profiles p
         ON p.id = cp_other.user_id
       ORDER BY COALESCE(c.last_message_at, c.created_at) DESC`,
      [userId]
    );

    const conversations = result.rows.map((r) => ({
      id: r.id,
      isDirect: r.isDirect,
      lastMessageAt: r.lastMessageAt,
      lastMessagePreview: r.lastMessagePreview || '',
      lastMessageSenderId: r.lastMessageSenderId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      unreadCount: r.unreadCount || 0,
      otherLastReadAt: r.otherLastReadAt,
      participant: {
        id: r.participantId,
        name: r.participantName,
        rollNumber: r.participantRoll,
        avatarUrl: r.participantAvatarUrl || null,
        department: r.participantDepartment || '',
        lastSeenAt: r.participantLastSeenAt,
      },
    }));

    res.json({ success: true, data: conversations });
  } catch (err) {
    console.error('Error listing conversations:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load conversations' });
  }
};

/**
 * Start or retrieve a 1-to-1 conversation with a recipient (preventing duplicates)
 */
export const createOrGetConversation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { recipientId, rollNumber } = req.body;

    let recipientRes;
    if (recipientId && isUuid(recipientId)) {
      recipientRes = await pool.query(
        `SELECT id, full_name, roll_number, avatar_url, COALESCE(department, '') AS department, last_seen_at
         FROM public.profiles WHERE id = $1`,
        [recipientId]
      );
    } else if (rollNumber) {
      recipientRes = await pool.query(
        `SELECT id, full_name, roll_number, avatar_url, COALESCE(department, '') AS department, last_seen_at
         FROM public.profiles WHERE roll_number = $1`,
        [String(rollNumber).trim().toUpperCase()]
      );
    } else {
      return res.status(400).json({ success: false, message: 'recipientId or rollNumber is required' });
    }

    if (recipientRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Recipient user not found' });
    }

    const recipient = recipientRes.rows[0];
    if (recipient.id === userId) {
      return res.status(400).json({ success: false, message: 'Cannot start a conversation with yourself' });
    }

    const conversation = await findOrCreateDirectConversation(userId, recipient.id);

    res.status(200).json({
      success: true,
      data: {
        id: conversation.id,
        isDirect: conversation.is_direct,
        lastMessageAt: conversation.last_message_at,
        lastMessagePreview: conversation.last_message_preview || '',
        lastMessageSenderId: conversation.last_message_sender_id,
        createdAt: conversation.created_at,
        updatedAt: conversation.updated_at,
        unreadCount: 0,
        participant: {
          id: recipient.id,
          name: recipient.full_name,
          rollNumber: recipient.roll_number,
          avatarUrl: recipient.avatar_url || null,
          department: recipient.department || '',
          lastSeenAt: recipient.last_seen_at,
        },
      },
    });
  } catch (err) {
    console.error('Error creating conversation:', err.message);
    res.status(500).json({ success: false, message: 'Failed to open conversation' });
  }
};

/**
 * Get messages in a conversation (strictly restricted to participants)
 */
export const getConversationMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.params;

    if (!isUuid(conversationId)) {
      return res.status(400).json({ success: false, message: 'Invalid conversation ID' });
    }

    const allowed = await isParticipant(conversationId, userId);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not a participant in this conversation',
      });
    }

    const otherPartRes = await pool.query(
      'SELECT last_read_at FROM public.conversation_participants WHERE conversation_id = $1 AND user_id <> $2 LIMIT 1',
      [conversationId, userId]
    );
    const otherLastReadAt = otherPartRes.rows[0]?.last_read_at || null;

    const msgRes = await pool.query(
      `SELECT 
         m.id,
         m.conversation_id,
         m.sender_id,
         m.content,
         COALESCE(m.attachments, '[]'::jsonb) AS attachments,
         m.created_at,
         p.full_name AS sender_name,
         p.roll_number AS sender_roll,
         p.avatar_url AS sender_avatar_url
       FROM public.messages m
       JOIN public.profiles p ON p.id = m.sender_id
       WHERE m.conversation_id = $1
       ORDER BY m.created_at ASC`,
      [conversationId]
    );

    const allPaths = [];
    for (const row of msgRes.rows) {
      if (Array.isArray(row.attachments)) {
        for (const att of row.attachments) {
          if (att?.storagePath) allPaths.push(att.storagePath);
        }
      }
    }

    const signedUrlMap = await signAttachmentPaths(req.accessToken, allPaths);
    const messages = msgRes.rows.map((row) =>
      formatMessageRow(row, signedUrlMap, otherLastReadAt, userId)
    );

    res.json({ success: true, data: messages });
  } catch (err) {
    console.error('Error fetching conversation messages:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load messages' });
  }
};

/**
 * Send a text and/or image message in a conversation
 * Sender is ALWAYS derived from req.user.id (never trusted from req.body).
 */
export const sendMessageToConversation = async (req, res) => {
  try {
    const senderId = req.user.id;
    const { conversationId } = req.params;
    const { content, text, attachments } = req.body;

    if (!isUuid(conversationId)) {
      return res.status(400).json({ success: false, message: 'Invalid conversation ID' });
    }

    const allowed = await isParticipant(conversationId, senderId);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You cannot send messages to a conversation you do not belong to',
      });
    }

    const cleanText = typeof (content ?? text) === 'string' ? (content ?? text).trim() : '';
    const rawAttachments = Array.isArray(attachments) ? attachments : [];
    const cleanAttachments = sanitizeAttachments(rawAttachments, conversationId, senderId);

    if (rawAttachments.length > 0 && cleanAttachments.length !== rawAttachments.length) {
      return res.status(403).json({
        success: false,
        message: 'Invalid attachment ownership or path for this conversation',
      });
    }

    if (!cleanText && cleanAttachments.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Message text or an image attachment is required',
      });
    }

    const previewText = cleanText
      ? cleanText.slice(0, 120)
      : cleanAttachments.length === 1
      ? '📷 Sent an image'
      : `📷 Sent ${cleanAttachments.length} images`;

    const client = await pool.connect();
    let insertedMsg;
    try {
      await client.query('BEGIN');

      const msgRes = await client.query(
        `INSERT INTO public.messages (conversation_id, sender_id, content, attachments)
         VALUES ($1, $2, $3, $4::jsonb)
         RETURNING id, conversation_id, sender_id, content, attachments, created_at`,
        [conversationId, senderId, cleanText, JSON.stringify(cleanAttachments)]
      );
      insertedMsg = msgRes.rows[0];

      for (const att of cleanAttachments) {
        await client.query(
          `INSERT INTO public.message_attachments
             (message_id, conversation_id, uploader_id, storage_bucket, storage_path, file_name, mime_type, file_size)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            insertedMsg.id,
            conversationId,
            senderId,
            att.storageBucket,
            att.storagePath,
            att.fileName,
            att.mimeType,
            att.fileSize,
          ]
        );
      }

      await client.query(
        `UPDATE public.conversations
         SET last_message_at = $1,
             last_message_preview = $2,
             last_message_sender_id = $3,
             updated_at = NOW()
         WHERE id = $4`,
        [insertedMsg.created_at, previewText, senderId, conversationId]
      );

      await client.query(
        `UPDATE public.conversation_participants
         SET last_read_at = NOW()
         WHERE conversation_id = $1 AND user_id = $2`,
        [conversationId, senderId]
      );

      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK');
      throw txErr;
    } finally {
      client.release();
    }

    const signedUrlMap = await signAttachmentPaths(
      req.accessToken,
      cleanAttachments.map((a) => a.storagePath)
    );

    const profile = req.profile;
    const formatted = formatMessageRow(
      {
        ...insertedMsg,
        sender_name: profile?.full_name || 'Student',
        sender_roll: profile?.roll_number || '',
        sender_avatar_url: profile?.avatar_url || null,
      },
      signedUrlMap,
      null,
      senderId
    );

    res.status(201).json({ success: true, data: formatted });
  } catch (err) {
    console.error('Error sending message:', err.message);
    res.status(500).json({ success: false, message: 'Failed to send message' });
  }
};

/**
 * Mark a conversation as read for the current user
 */
export const markConversationRead = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.params;

    if (!isUuid(conversationId)) {
      return res.status(400).json({ success: false, message: 'Invalid conversation ID' });
    }

    const upd = await pool.query(
      `UPDATE public.conversation_participants
       SET last_read_at = NOW()
       WHERE conversation_id = $1 AND user_id = $2
       RETURNING last_read_at`,
      [conversationId, userId]
    );

    if (upd.rows.length === 0) {
      return res.status(403).json({ success: false, message: 'Forbidden: Not a participant' });
    }

    res.json({ success: true, data: { lastReadAt: upd.rows[0].last_read_at } });
  } catch (err) {
    console.error('Error marking conversation read:', err.message);
    res.status(500).json({ success: false, message: 'Failed to mark conversation as read' });
  }
};

/**
 * Generate a fresh signed URL for a private DM attachment (authorized participants only)
 */
export const signConversationAttachment = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.params;
    const { storagePath } = req.body;

    if (!isUuid(conversationId) || !storagePath || typeof storagePath !== 'string') {
      return res.status(400).json({ success: false, message: 'Valid conversationId and storagePath are required' });
    }

    const allowed = await isParticipant(conversationId, userId);
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Forbidden: Not a conversation participant' });
    }

    // Verify attachment actually belongs to this conversation
    const attCheck = await pool.query(
      'SELECT 1 FROM public.message_attachments WHERE conversation_id = $1 AND storage_path = $2',
      [conversationId, storagePath.trim()]
    );

    if (attCheck.rows.length === 0 && !storagePath.trim().startsWith(`${conversationId}/`)) {
      return res.status(404).json({ success: false, message: 'Attachment not found in this conversation' });
    }

    const signedUrlMap = await signAttachmentPaths(req.accessToken, [storagePath.trim()]);
    const signedUrl = signedUrlMap[storagePath.trim()];

    if (!signedUrl) {
      return res.status(500).json({ success: false, message: 'Failed to generate signed URL' });
    }

    res.json({ success: true, data: { signedUrl } });
  } catch (err) {
    console.error('Error signing attachment:', err.message);
    res.status(500).json({ success: false, message: 'Failed to sign attachment' });
  }
};

/**
 * Legacy route compatibility: GET /api/messages/:rollNumber
 */
export const getDirectMessages = async (req, res) => {
  try {
    const roll = String(req.params.rollNumber || '').trim().toUpperCase();
    const rec = await pool.query('SELECT id FROM public.profiles WHERE roll_number = $1', [roll]);
    if (rec.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Recipient not found' });
    }
    const conv = await findOrCreateDirectConversation(req.user.id, rec.rows[0].id);
    req.params.conversationId = conv.id;
    return getConversationMessages(req, res);
  } catch (err) {
    console.error('Error in legacy getDirectMessages:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load messages' });
  }
};

/**
 * Legacy route compatibility: POST /api/messages/:rollNumber
 */
export const sendDirectMessage = async (req, res) => {
  try {
    const roll = String(req.params.rollNumber || '').trim().toUpperCase();
    const rec = await pool.query('SELECT id FROM public.profiles WHERE roll_number = $1', [roll]);
    if (rec.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Recipient not found' });
    }
    const conv = await findOrCreateDirectConversation(req.user.id, rec.rows[0].id);
    req.params.conversationId = conv.id;
    return sendMessageToConversation(req, res);
  } catch (err) {
    console.error('Error in legacy sendDirectMessage:', err.message);
    res.status(500).json({ success: false, message: 'Failed to send message' });
  }
};
