import { pool } from '../config/db.js';
import { isValidUuid } from './canteenController.js';
import { createNotificationTx } from './notificationController.js';

/**
 * Overview telemetry & metrics
 */
export const getAdminOverview = async (req, res) => {
  try {
    const [canteen, events, ann, posts, users, pendingVerif, totalOrders] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM public.menu_items'),
      pool.query('SELECT COUNT(*) FROM public.events'),
      pool.query('SELECT COUNT(*) FROM public.announcements'),
      pool.query('SELECT COUNT(*) FROM public.posts'),
      pool.query('SELECT COUNT(*) FROM public.profiles'),
      pool.query("SELECT COUNT(*) FROM public.orders WHERE status = 'payment_verification_pending'"),
      pool.query('SELECT COUNT(*) FROM public.orders'),
    ]);

    res.json({
      success: true,
      data: {
        canteenCount: parseInt(canteen.rows[0].count),
        eventsCount: parseInt(events.rows[0].count),
        announcementsCount: parseInt(ann.rows[0].count),
        postsCount: parseInt(posts.rows[0].count),
        usersCount: parseInt(users.rows[0].count),
        pendingVerificationCount: parseInt(pendingVerif.rows[0].count),
        ordersCount: parseInt(totalOrders.rows[0].count),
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

/* ============================================================================
 * CANTEEN ORDER VERIFICATION & FULFILLMENT LIFECYCLE
 * ============================================================================ */

const formatAdminOrder = (row, itemRows = []) => ({
  id: row.id,
  orderNumber: row.order_number ? Number(row.order_number) : null,
  orderCode: row.order_code || (row.order_number ? `CC${row.order_number}` : null),
  userId: row.user_id,
  studentName: row.student_name || 'Student',
  rollNumber: row.roll_number || 'N/A',
  totalAmount: Number(row.total_amount || 0),
  status: row.status,
  paymentStatus: row.payment_status,
  paymentMethod: row.payment_method || 'upi',
  paymentRequestedAt: row.payment_requested_at || null,
  paymentVerifiedAt: row.payment_verified_at || null,
  paymentVerifiedBy: row.payment_verified_by || null,
  paymentVerifiedByName: row.verified_by_name || null,
  paymentRejectedAt: row.payment_rejected_at || null,
  paymentRejectedBy: row.payment_rejected_by || null,
  paymentRejectedByName: row.rejected_by_name || null,
  rejectionReason: row.rejection_reason || null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  items: itemRows.map((item) => ({
    id: item.id,
    menuItemId: item.menu_item_id,
    itemName: item.item_name,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unit_price),
    subtotal: Number((Number(item.unit_price) * Number(item.quantity)).toFixed(2)),
  })),
});

const fetchAdminOrderWithItems = async (dbClient, orderId) => {
  const orderRes = await dbClient.query(
    `SELECT o.*,
            p.full_name AS student_name,
            p.roll_number AS roll_number,
            pv.full_name AS verified_by_name,
            pr.full_name AS rejected_by_name
     FROM public.orders o
     LEFT JOIN public.profiles p ON o.user_id = p.id
     LEFT JOIN public.profiles pv ON o.payment_verified_by = pv.id
     LEFT JOIN public.profiles pr ON o.payment_rejected_by = pr.id
     WHERE o.id = $1
     LIMIT 1`,
    [orderId]
  );
  if (orderRes.rows.length === 0) return null;

  const itemsRes = await dbClient.query(
    'SELECT * FROM public.order_items WHERE order_id = $1 ORDER BY created_at ASC',
    [orderId]
  );
  return formatAdminOrder(orderRes.rows[0], itemsRes.rows);
};

export const getAdminOrders = async (req, res) => {
  try {
    const { status } = req.query;
    const params = [];
    let whereClause = '';

    if (status === 'confirmed_preparing') {
      whereClause = "WHERE o.status IN ('confirmed', 'preparing')";
    } else if (status && status !== 'all') {
      whereClause = 'WHERE o.status = $1';
      params.push(status);
    }

    const ordersRes = await pool.query(
      `SELECT o.*,
              p.full_name AS student_name,
              p.roll_number AS roll_number,
              pv.full_name AS verified_by_name,
              pr.full_name AS rejected_by_name
       FROM public.orders o
       LEFT JOIN public.profiles p ON o.user_id = p.id
       LEFT JOIN public.profiles pv ON o.payment_verified_by = pv.id
       LEFT JOIN public.profiles pr ON o.payment_rejected_by = pr.id
       ${whereClause}
       ORDER BY
         CASE WHEN o.status = 'payment_verification_pending' THEN 0 ELSE 1 END,
         o.payment_requested_at DESC NULLS LAST,
         o.created_at DESC
       LIMIT 100`,
      params
    );

    const orderIds = ordersRes.rows.map((r) => r.id);
    const itemsByOrder = new Map();

    if (orderIds.length > 0) {
      const itemsRes = await pool.query(
        'SELECT * FROM public.order_items WHERE order_id = ANY($1::uuid[]) ORDER BY created_at ASC',
        [orderIds]
      );
      for (const item of itemsRes.rows) {
        if (!itemsByOrder.has(item.order_id)) {
          itemsByOrder.set(item.order_id, []);
        }
        itemsByOrder.get(item.order_id).push(item);
      }
    }

    const countsRes = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'pending_payment')::int AS awaiting_payment,
        COUNT(*) FILTER (WHERE status = 'payment_verification_pending')::int AS awaiting_verification,
        COUNT(*) FILTER (WHERE status = 'payment_verification_pending')::int AS pending_verification,
        COUNT(*) FILTER (WHERE status IN ('confirmed', 'preparing'))::int AS confirmed_preparing,
        COUNT(*) FILTER (WHERE status IN ('confirmed', 'preparing', 'ready'))::int AS active_kitchen,
        COUNT(*) FILTER (WHERE status = 'ready')::int AS ready,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
        COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected,
        COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
        COUNT(*)::int AS total_orders
      FROM public.orders
    `);

    res.json({
      success: true,
      summary: countsRes.rows[0] || {
        awaiting_payment: 0,
        awaiting_verification: 0,
        pending_verification: 0,
        confirmed_preparing: 0,
        active_kitchen: 0,
        ready: 0,
        completed: 0,
        rejected: 0,
        cancelled: 0,
        total_orders: 0,
      },
      data: ordersRes.rows.map((row) => formatAdminOrder(row, itemsByOrder.get(row.id) || [])),
    });
  } catch (err) {
    console.error('Error getting admin canteen orders:', err.message);
    res.status(500).json({ success: false, message: 'Failed to load canteen orders' });
  }
};

export const confirmOrderPayment = async (req, res) => {
  const { id } = req.params;
  if (!isValidUuid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid order ID format' });
  }

  const adminId = req.user.id;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const lockRes = await client.query('SELECT * FROM public.orders WHERE id = $1 FOR UPDATE', [id]);
    if (lockRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const orderRow = lockRes.rows[0];

    if (orderRow.payment_status === 'verified' || orderRow.status === 'confirmed') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Payment for this order has already been confirmed.',
      });
    }

    if (!['payment_verification_pending', 'pending_payment'].includes(orderRow.status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Cannot confirm payment for an order in status "${orderRow.status}"`,
      });
    }

    await client.query(
      `UPDATE public.orders
       SET payment_status = 'verified',
           status = 'confirmed',
           payment_verified_at = NOW(),
           payment_verified_by = $2,
           updated_at = NOW()
       WHERE id = $1`,
      [id, adminId]
    );

    const committedOrder = await fetchAdminOrderWithItems(client, id);
    const totalFormatted = Number(committedOrder.totalAmount || 0).toFixed(2);

    const notification = await createNotificationTx(client, {
      userId: committedOrder.userId,
      orderId: committedOrder.id,
      type: 'canteen_payment_verified',
      title: `Payment Verified · Order ${committedOrder.orderCode}`,
      message: `Your payment of ₹${totalFormatted} for order ${committedOrder.orderCode} has been verified. Your order is now being processed.`,
      metadata: {
        orderCode: committedOrder.orderCode,
        amount: totalFormatted,
        status: 'confirmed',
      },
      dedupeKey: `order:${committedOrder.id}:verified`,
    });

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: `Payment verified and order ${committedOrder.orderCode} moved to kitchen workflow.`,
      notification,
      data: committedOrder,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error confirming order payment:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to confirm order payment' });
  } finally {
    client.release();
  }
};

export const rejectOrderPayment = async (req, res) => {
  const { id } = req.params;
  if (!isValidUuid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid order ID format' });
  }

  const adminId = req.user.id;
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';
  if (!reason) {
    return res.status(400).json({
      success: false,
      message: 'Please provide a rejection reason so the student knows why payment could not be verified.',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const lockRes = await client.query('SELECT * FROM public.orders WHERE id = $1 FOR UPDATE', [id]);
    if (lockRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const orderRow = lockRes.rows[0];
    if (orderRow.status === 'rejected' || orderRow.payment_status === 'rejected') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Payment for this order has already been rejected.',
      });
    }

    if (
      orderRow.payment_status === 'verified' ||
      ['confirmed', 'preparing', 'ready', 'completed'].includes(orderRow.status)
    ) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Cannot reject payment for an already verified/confirmed order.',
      });
    }

    if (!['payment_verification_pending', 'pending_payment'].includes(orderRow.status)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Cannot reject payment for an order in status "${orderRow.status}"`,
      });
    }

    await client.query(
      `UPDATE public.orders
       SET payment_status = 'rejected',
           status = 'rejected',
           payment_rejected_at = NOW(),
           payment_rejected_by = $2,
           rejection_reason = $3,
           updated_at = NOW()
       WHERE id = $1`,
      [id, adminId, reason]
    );

    const updatedOrder = await fetchAdminOrderWithItems(client, id);

    const notification = await createNotificationTx(client, {
      userId: updatedOrder.userId,
      orderId: updatedOrder.id,
      type: 'canteen_payment_rejected',
      title: `Payment Not Verified · Order ${updatedOrder.orderCode}`,
      message: `Your payment for order ${updatedOrder.orderCode} was not verified. Reason: ${reason}`,
      metadata: {
        orderCode: updatedOrder.orderCode,
        reason,
        status: 'rejected',
      },
      dedupeKey: `order:${updatedOrder.id}:rejected`,
    });

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: `Payment rejected for order ${updatedOrder.orderCode}.`,
      notification,
      data: updatedOrder,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error rejecting order payment:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to reject order payment' });
  } finally {
    client.release();
  }
};

const ALLOWED_LIFECYCLE_TRANSITIONS = {
  pending_payment: ['cancelled'],
  payment_verification_pending: ['cancelled'],
  confirmed: ['preparing', 'ready', 'completed', 'cancelled'],
  preparing: ['ready', 'completed', 'cancelled'],
  ready: ['completed', 'cancelled'],
};

const STATUS_NOTIFICATION_COPY = {
  preparing: (code) => ({
    title: `Order ${code} is Being Prepared`,
    message: `The canteen kitchen has started preparing your order ${code}.`,
  }),
  ready: (code) => ({
    title: `Order ${code} Ready for Pickup`,
    message: `Your canteen order ${code} is ready! Please pick it up at the counter.`,
  }),
  completed: (code) => ({
    title: `Order ${code} Completed`,
    message: `Your canteen order ${code} has been marked completed. Enjoy your meal!`,
  }),
  cancelled: (code) => ({
    title: `Order ${code} Cancelled`,
    message: `Your canteen order ${code} has been cancelled by the canteen admin.`,
  }),
};

export const updateOrderStatus = async (req, res) => {
  const { id } = req.params;
  const nextStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';

  if (!isValidUuid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid order ID format' });
  }
  if (!nextStatus) {
    return res.status(400).json({ success: false, message: 'Target order status is required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const lockRes = await client.query('SELECT * FROM public.orders WHERE id = $1 FOR UPDATE', [id]);
    if (lockRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const orderRow = lockRes.rows[0];
    const allowedNext = ALLOWED_LIFECYCLE_TRANSITIONS[orderRow.status] || [];
    if (!allowedNext.includes(nextStatus)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Cannot transition order from "${orderRow.status}" to "${nextStatus}"`,
      });
    }

    if (['preparing', 'ready', 'completed'].includes(nextStatus) && orderRow.payment_status !== 'verified') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Order payment must be verified before preparing or completing the order.',
      });
    }

    await client.query('UPDATE public.orders SET status = $2, updated_at = NOW() WHERE id = $1', [id, nextStatus]);
    const updatedOrder = await fetchAdminOrderWithItems(client, id);

    const copyFn = STATUS_NOTIFICATION_COPY[nextStatus];
    let notification = null;
    if (copyFn) {
      const copy = copyFn(updatedOrder.orderCode);
      notification = await createNotificationTx(client, {
        userId: updatedOrder.userId,
        orderId: updatedOrder.id,
        type: 'canteen_order_status',
        title: copy.title,
        message: copy.message,
        metadata: {
          orderCode: updatedOrder.orderCode,
          status: nextStatus,
        },
        dedupeKey: `order:${updatedOrder.id}:status:${nextStatus}`,
      });
    }

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: `Order ${updatedOrder.orderCode} updated to ${nextStatus}`,
      notification,
      data: updatedOrder,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error updating order status:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to update order status' });
  } finally {
    client.release();
  }
};
