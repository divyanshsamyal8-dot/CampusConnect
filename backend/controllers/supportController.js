import { pool } from '../config/db.js';

export const submitSupportTicket = async (req, res) => {
  try {
    const { text, issueType } = req.body;
    const userId = req.user.id;

    if (!text || !text.trim() || !issueType) {
      return res.status(400).json({ success: false, message: 'Description and issue type are required' });
    }

    const allowedTypes = ['bullying', 'emotional', 'facility', 'academic', 'other'];
    const cleanType = allowedTypes.includes(issueType) ? issueType : 'other';

    const result = await pool.query(
      `INSERT INTO public.support_tickets (user_id, issue_type, description, status)
       VALUES ($1, $2, $3, 'open')
       RETURNING id, issue_type AS "issueType", description AS text, status, created_at AS timestamp`,
      [userId, cleanType, text.trim()]
    );

    res.status(201).json({
      success: true,
      message: 'Report submitted confidentially. Authorized personnel will review it shortly.',
      data: result.rows[0],
    });
  } catch (err) {
    console.error('Error submitting support ticket:', err.message);
    res.status(500).json({ success: false, message: 'Failed to submit support report' });
  }
};

export const getMySupportTickets = async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await pool.query(
      `SELECT id, issue_type AS "issueType", description AS text, status, created_at AS timestamp
       FROM public.support_tickets
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error('Error loading support tickets:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load your support tickets' });
  }
};
