import { pool } from '../config/db.js';

export const getAnnouncements = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, title, content, sender, priority, category, is_published, created_at FROM public.announcements WHERE is_published = true ORDER BY created_at DESC'
    );
    const announcements = result.rows.map(r => ({
      id: r.id,
      title: r.title,
      content: r.content,
      sender: r.sender,
      priority: r.priority,
      category: r.category,
      is_published: r.is_published,
      date: new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    }));
    res.json({ success: true, count: announcements.length, data: announcements });
  } catch (err) {
    console.error('Error fetching announcements:', err.message);
    res.status(500).json({ success: false, message: 'Failed to retrieve campus announcements' });
  }
};
