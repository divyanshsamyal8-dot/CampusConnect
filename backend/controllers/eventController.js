import { pool } from '../config/db.js';

export const getEvents = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, title, description, date, location, category, attendees_count, is_published, created_at FROM public.events WHERE is_published = true ORDER BY created_at DESC'
    );
    const events = result.rows.map(r => ({
      id: r.id,
      title: r.title,
      description: r.description,
      date: r.date,
      location: r.location,
      category: r.category,
      attendees: parseInt(r.attendees_count || 0),
      is_published: r.is_published,
      registered: false,
    }));
    res.json({ success: true, count: events.length, data: events });
  } catch (err) {
    console.error('Error fetching events:', err.message);
    res.status(500).json({ success: false, message: 'Failed to retrieve campus events' });
  }
};

export const rsvpEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'UPDATE public.events SET attendees_count = attendees_count + 1 WHERE id = $1 RETURNING id, attendees_count',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    res.json({ success: true, data: { id, attendees: parseInt(result.rows[0].attendees_count), registered: true } });
  } catch (err) {
    console.error('Error in event RSVP:', err.message);
    res.status(500).json({ success: false, message: 'Failed to RSVP for event' });
  }
};
