import { pool } from '../config/db.js';

/**
 * Overview telemetry & metrics
 */
export const getAdminOverview = async (req, res) => {
  try {
    const [canteen, events, ann, posts, users] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM public.menu_items'),
      pool.query('SELECT COUNT(*) FROM public.events'),
      pool.query('SELECT COUNT(*) FROM public.announcements'),
      pool.query('SELECT COUNT(*) FROM public.posts'),
      pool.query('SELECT COUNT(*) FROM public.profiles'),
    ]);

    res.json({
      success: true,
      data: {
        canteenCount: parseInt(canteen.rows[0].count),
        eventsCount: parseInt(events.rows[0].count),
        announcementsCount: parseInt(ann.rows[0].count),
        postsCount: parseInt(posts.rows[0].count),
        usersCount: parseInt(users.rows[0].count),
        systemStatus: 'Operational',
        databaseEngine: 'Supabase PostgreSQL',
        currentAdmin: req.profile.full_name || 'Administrator',
      },
    });
  } catch (err) {
    console.error('Error getting admin overview:', err.message);
    res.status(500).json({ success: false, message: 'Failed to retrieve admin telemetry' });
  }
};

/* ==========================================
   CANTEEN ITEM MANAGEMENT (CRUD)
========================================== */
export const getAdminMenuItems = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM public.menu_items ORDER BY created_at DESC');
    res.json({ success: true, count: result.rows.length, data: result.rows });
  } catch (err) {
    console.error('Error getting admin menu items:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load menu items' });
  }
};

export const createMenuItem = async (req, res) => {
  try {
    const { name, description, category, price, image_url, is_available } = req.body;
    if (!name || price === undefined || !category) {
      return res.status(400).json({ success: false, message: 'Name, price, and category are required' });
    }

    const result = await pool.query(
      `INSERT INTO public.menu_items (name, description, category, price, image_url, is_available)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        name.trim(),
        description || '',
        category.toLowerCase().trim(),
        parseFloat(price),
        image_url || '🍽️',
        is_available !== undefined ? is_available : true,
      ]
    );

    res.status(201).json({ success: true, message: 'Menu item created', data: result.rows[0] });
  } catch (err) {
    console.error('Error creating menu item:', err.message);
    res.status(500).json({ success: false, message: 'Failed to create menu item' });
  }
};

export const updateMenuItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, category, price, image_url, is_available } = req.body;

    const result = await pool.query(
      `UPDATE public.menu_items
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           category = COALESCE($3, category),
           price = COALESCE($4, price),
           image_url = COALESCE($5, image_url),
           is_available = COALESCE($6, is_available),
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [
        name ? name.trim() : null,
        description !== undefined ? description : null,
        category ? category.toLowerCase().trim() : null,
        price !== undefined ? parseFloat(price) : null,
        image_url !== undefined ? image_url : null,
        is_available !== undefined ? is_available : null,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Menu item not found' });
    }

    res.json({ success: true, message: 'Menu item updated', data: result.rows[0] });
  } catch (err) {
    console.error('Error updating menu item:', err.message);
    res.status(500).json({ success: false, message: 'Failed to update menu item' });
  }
};

export const deleteMenuItem = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM public.menu_items WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Menu item not found' });
    }
    res.json({ success: true, message: 'Menu item deleted', data: { id } });
  } catch (err) {
    console.error('Error deleting menu item:', err.message);
    res.status(500).json({ success: false, message: 'Failed to delete menu item' });
  }
};

/* ==========================================
   EVENTS MANAGEMENT (CRUD)
========================================== */
export const getAdminEvents = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM public.events ORDER BY created_at DESC');
    res.json({ success: true, count: result.rows.length, data: result.rows });
  } catch (err) {
    console.error('Error getting admin events:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load events' });
  }
};

export const createEvent = async (req, res) => {
  try {
    const { title, description, date, location, category, is_published } = req.body;
    if (!title || !date || !location) {
      return res.status(400).json({ success: false, message: 'Title, date, and location are required' });
    }

    const result = await pool.query(
      `INSERT INTO public.events (title, description, date, location, category, is_published, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        title.trim(),
        description || '',
        date.trim(),
        location.trim(),
        category || 'Campus',
        is_published !== undefined ? is_published : true,
        req.user.id,
      ]
    );

    res.status(201).json({ success: true, message: 'Event created', data: result.rows[0] });
  } catch (err) {
    console.error('Error creating event:', err.message);
    res.status(500).json({ success: false, message: 'Failed to create event' });
  }
};

export const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, date, location, category, is_published } = req.body;

    const result = await pool.query(
      `UPDATE public.events
       SET title = COALESCE($1, title),
           description = COALESCE($2, description),
           date = COALESCE($3, date),
           location = COALESCE($4, location),
           category = COALESCE($5, category),
           is_published = COALESCE($6, is_published),
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [
        title ? title.trim() : null,
        description !== undefined ? description : null,
        date ? date.trim() : null,
        location ? location.trim() : null,
        category ? category : null,
        is_published !== undefined ? is_published : null,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    res.json({ success: true, message: 'Event updated', data: result.rows[0] });
  } catch (err) {
    console.error('Error updating event:', err.message);
    res.status(500).json({ success: false, message: 'Failed to update event' });
  }
};

export const deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM public.events WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    res.json({ success: true, message: 'Event deleted', data: { id } });
  } catch (err) {
    console.error('Error deleting event:', err.message);
    res.status(500).json({ success: false, message: 'Failed to delete event' });
  }
};

/* ==========================================
   ANNOUNCEMENTS MANAGEMENT (CRUD)
========================================== */
export const getAdminAnnouncements = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM public.announcements ORDER BY created_at DESC');
    res.json({ success: true, count: result.rows.length, data: result.rows });
  } catch (err) {
    console.error('Error getting admin announcements:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load announcements' });
  }
};

export const createAnnouncement = async (req, res) => {
  try {
    const { title, content, sender, priority, category, is_published } = req.body;
    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'Title and content are required' });
    }

    const result = await pool.query(
      `INSERT INTO public.announcements (title, content, sender, priority, category, is_published, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        title.trim(),
        content.trim(),
        sender || 'Campus Administration',
        priority || 'Medium',
        category || 'General',
        is_published !== undefined ? is_published : true,
        req.user.id,
      ]
    );

    res.status(201).json({ success: true, message: 'Announcement created', data: result.rows[0] });
  } catch (err) {
    console.error('Error creating announcement:', err.message);
    res.status(500).json({ success: false, message: 'Failed to create announcement' });
  }
};

export const updateAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, sender, priority, category, is_published } = req.body;

    const result = await pool.query(
      `UPDATE public.announcements
       SET title = COALESCE($1, title),
           content = COALESCE($2, content),
           sender = COALESCE($3, sender),
           priority = COALESCE($4, priority),
           category = COALESCE($5, category),
           is_published = COALESCE($6, is_published),
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [
        title ? title.trim() : null,
        content ? content.trim() : null,
        sender ? sender.trim() : null,
        priority ? priority : null,
        category ? category : null,
        is_published !== undefined ? is_published : null,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Announcement not found' });
    }

    res.json({ success: true, message: 'Announcement updated', data: result.rows[0] });
  } catch (err) {
    console.error('Error updating announcement:', err.message);
    res.status(500).json({ success: false, message: 'Failed to update announcement' });
  }
};

export const deleteAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('DELETE FROM public.announcements WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Announcement not found' });
    }
    res.json({ success: true, message: 'Announcement deleted', data: { id } });
  } catch (err) {
    console.error('Error deleting announcement:', err.message);
    res.status(500).json({ success: false, message: 'Failed to delete announcement' });
  }
};
