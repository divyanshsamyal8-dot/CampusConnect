import { pool } from '../config/db.js';
import { isValidUuid } from './canteenController.js';

/**
 * Formats a notification row for API consumers.
 */
export const formatNotification = (row) => ({
  id: row.id,
  userId: row.user_id,
  orderId: row.order_id || null,
  type: row.type,
  title: row.title,
  message: row.message,
  isRead: Boolean(row.is_read),
  readAt: row.read_at || null,
  metadata: row.metadata || {},
  createdAt: row.created_at,
});

/**
 * Inserts a persistent in-app notification inside an existing database transaction.
 * Deduplicates safely via (user_id, dedupe_key) so duplicate requests cannot emit duplicate notifications.
 */
export const createNotificationTx = async (
  dbClient,
  { userId, orderId = null, type = 'canteen_order', title, message, metadata = {}, dedupeKey = null }
) => {
  if (!userId || !title || !message) return null;

  const res = await dbClient.query(
    `INSERT INTO public.notifications (user_id, order_id, type, title, message, metadata, dedupe_key)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
     ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
     RETURNING *`,
    [userId, orderId, type, title, message, JSON.stringify(metadata), dedupeKey]
  );

  return res.rows[0] ? formatNotification(res.rows[0]) : null;
};

/**
 * GET /api/notifications — lists persistent notifications belonging strictly to req.user.id.
 */
export const getMyNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    const [listRes, countRes] = await Promise.all([
      pool.query(
        'SELECT * FROM public.notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
        [userId]
      ),
      pool.query(
        'SELECT COUNT(*)::int AS unread_count FROM public.notifications WHERE user_id = $1 AND is_read = FALSE',
        [userId]
      ),
    ]);

    return res.json({
      success: true,
      unreadCount: countRes.rows[0]?.unread_count || 0,
      data: listRes.rows.map(formatNotification),
    });
  } catch (err) {
    console.error('Error fetching notifications:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to load notifications' });
  }
};

/**
 * PATCH /api/notifications/:id/read — marks a single notification read for req.user.id.
 */
export const markNotificationAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification ID format' });
    }

    const existingRes = await pool.query('SELECT * FROM public.notifications WHERE id = $1 LIMIT 1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    if (existingRes.rows[0].user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You are not authorized to update this notification' });
    }

    const updatedRes = await pool.query(
      `UPDATE public.notifications
       SET is_read = TRUE,
           read_at = COALESCE(read_at, NOW())
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [id, req.user.id]
    );

    return res.json({
      success: true,
      data: formatNotification(updatedRes.rows[0]),
    });
  } catch (err) {
    console.error('Error marking notification as read:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to update notification' });
  }
};

/**
 * POST /api/notifications/read-all — marks all unread notifications read for req.user.id.
 */
export const markAllNotificationsAsRead = async (req, res) => {
  try {
    await pool.query(
      `UPDATE public.notifications
       SET is_read = TRUE,
           read_at = COALESCE(read_at, NOW())
       WHERE user_id = $1 AND is_read = FALSE`,
      [req.user.id]
    );

    return res.json({
      success: true,
      message: 'All notifications marked as read',
    });
  } catch (err) {
    console.error('Error marking all notifications as read:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to update notifications' });
  }
};
