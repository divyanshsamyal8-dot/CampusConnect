import { pool } from '../config/db.js';
import { buildOrderPaymentPayload, getCanteenUpiConfig } from '../utils/upi.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isValidUuid = (value) => typeof value === 'string' && UUID_REGEX.test(value.trim());

/**
 * Formats an order row + its items consistently for API responses.
 */
export const formatStudentOrder = (orderRow, itemRows = [], includePayment = false) => {
  const orderCode = orderRow.order_code || (orderRow.order_number ? `CC${orderRow.order_number}` : null);
  const totalAmount = Number(orderRow.total_amount || 0);

  let payment = null;
  let paymentConfigError = null;
  if (includePayment && orderCode && totalAmount > 0) {
    try {
      payment = buildOrderPaymentPayload({ orderCode, totalAmount });
    } catch (err) {
      paymentConfigError = err.message;
    }
  }

  return {
    id: orderRow.id,
    orderId: orderRow.id,
    orderNumber: orderRow.order_number ? Number(orderRow.order_number) : null,
    orderCode,
    userId: orderRow.user_id,
    totalAmount,
    total: totalAmount,
    status: orderRow.status,
    paymentStatus: orderRow.payment_status,
    paymentMethod: orderRow.payment_method || 'upi',
    paymentRequestedAt: orderRow.payment_requested_at || null,
    paymentVerifiedAt: orderRow.payment_verified_at || null,
    paymentRejectedAt: orderRow.payment_rejected_at || null,
    rejectionReason: orderRow.rejection_reason || null,
    createdAt: orderRow.created_at,
    updatedAt: orderRow.updated_at,
    items: itemRows.map((item) => ({
      id: item.id,
      menuItemId: item.menu_item_id,
      itemName: item.item_name,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
      subtotal: Number((Number(item.unit_price) * Number(item.quantity)).toFixed(2)),
    })),
    ...(payment ? { payment } : {}),
    ...(paymentConfigError ? { paymentConfigError } : {}),
  };
};

export const getMenu = async (req, res) => {
  try {
    const { category } = req.query;
    let query =
      'SELECT id, name, description, category, price, image_url, is_available FROM public.menu_items WHERE is_available = true';
    const params = [];

    if (category && category !== 'all') {
      query += ' AND category = $1';
      params.push(category);
    }

    query += ' ORDER BY category, name';
    const result = await pool.query(query, params);

    const items = result.rows.map((row) => ({
      id: row.id,
      n: row.name,
      name: row.name,
      description: row.description,
      p: parseFloat(row.price),
      price: parseFloat(row.price),
      category: row.category,
      icon: row.image_url || '🍽️',
      image_url: row.image_url,
      is_available: row.is_available,
    }));

    res.json({ success: true, count: items.length, data: items });
  } catch (err) {
    console.error('Error fetching canteen menu:', err.message);
    res.status(500).json({ success: false, message: 'Failed to retrieve canteen menu' });
  }
};

/**
 * Normalizes and validates requested cart items into [{ menuItemId, quantity }].
 */
const normalizeRequestedItems = (rawItems) => {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'Cart items cannot be empty' };
  }

  const qtyByMenuId = new Map();
  for (const entry of rawItems) {
    const menuItemId = entry?.menuItemId || entry?.id;
    const rawQty = entry?.quantity ?? 1;
    const quantity = Number(rawQty);

    if (!isValidUuid(menuItemId)) {
      return { error: 'Every cart item must reference a valid menu item ID' };
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return { error: 'Item quantity must be a whole number between 1 and 50' };
    }

    const prevQty = qtyByMenuId.get(menuItemId) || 0;
    const nextQty = prevQty + quantity;
    if (nextQty > 50) {
      return { error: 'Maximum quantity per item in a single order is 50' };
    }
    qtyByMenuId.set(menuItemId, nextQty);
  }

  return {
    items: Array.from(qtyByMenuId.entries()).map(([menuItemId, quantity]) => ({
      menuItemId,
      quantity,
    })),
  };
};

export const placeOrder = async (req, res) => {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }

  const normalized = normalizeRequestedItems(req.body?.items);
  if (normalized.error) {
    return res.status(400).json({ success: false, message: normalized.error });
  }

  // Fail fast if Canteen UPI config is not configured on backend
  try {
    getCanteenUpiConfig();
  } catch (cfgErr) {
    return res.status(cfgErr.status || 500).json({ success: false, message: cfgErr.message });
  }

  const rawKey = req.body?.idempotencyKey || req.headers['idempotency-key'] || null;
  const idempotencyKey =
    typeof rawKey === 'string' && rawKey.trim().length > 0 ? rawKey.trim().slice(0, 120) : null;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (idempotencyKey) {
      const existingRes = await client.query(
        'SELECT * FROM public.orders WHERE user_id = $1 AND idempotency_key = $2 LIMIT 1',
        [userId, idempotencyKey]
      );
      if (existingRes.rows.length > 0) {
        const existingOrder = existingRes.rows[0];
        const existingItems = await client.query(
          'SELECT * FROM public.order_items WHERE order_id = $1 ORDER BY created_at ASC',
          [existingOrder.id]
        );
        await client.query('COMMIT');
        return res.status(200).json({
          success: true,
          idempotent: true,
          message: 'Existing order retrieved',
          data: formatStudentOrder(existingOrder, existingItems.rows, true),
        });
      }
    }

    const menuIds = normalized.items.map((item) => item.menuItemId);
    const menuRes = await client.query(
      'SELECT id, name, price, is_available FROM public.menu_items WHERE id = ANY($1::uuid[])',
      [menuIds]
    );

    const menuMap = new Map(menuRes.rows.map((row) => [row.id, row]));
    const authoritativeLines = [];
    let authoritativeTotal = 0;

    for (const reqItem of normalized.items) {
      const menuRow = menuMap.get(reqItem.menuItemId);
      if (!menuRow) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: 'One or more selected menu items no longer exist',
        });
      }
      if (!menuRow.is_available) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: `"${menuRow.name}" is currently unavailable`,
        });
      }

      const unitPrice = Number(menuRow.price);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: `Invalid menu price configured for "${menuRow.name}"`,
        });
      }

      const lineTotal = unitPrice * reqItem.quantity;
      authoritativeTotal += lineTotal;
      authoritativeLines.push({
        menuItemId: menuRow.id,
        itemName: menuRow.name,
        quantity: reqItem.quantity,
        unitPrice: Number(unitPrice.toFixed(2)),
      });
    }

    const finalTotal = Number(authoritativeTotal.toFixed(2));
    if (!Number.isFinite(finalTotal) || finalTotal <= 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Order total must be greater than zero' });
    }

    const insertOrderRes = await client.query(
      `INSERT INTO public.orders (user_id, total_amount, status, payment_status, payment_method, idempotency_key)
       VALUES ($1, $2, 'pending_payment', 'pending', 'upi', $3)
       RETURNING *`,
      [userId, finalTotal, idempotencyKey]
    );

    const insertedOrder = insertOrderRes.rows[0];
    const orderCode = `CC${insertedOrder.order_number}`;

    const updatedOrderRes = await client.query(
      'UPDATE public.orders SET order_code = $1 WHERE id = $2 RETURNING *',
      [orderCode, insertedOrder.id]
    );
    const orderRow = updatedOrderRes.rows[0];

    const insertedItems = [];
    for (const line of authoritativeLines) {
      const itemRes = await client.query(
        `INSERT INTO public.order_items (order_id, menu_item_id, item_name, quantity, unit_price)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [orderRow.id, line.menuItemId, line.itemName, line.quantity, line.unitPrice]
      );
      insertedItems.push(itemRes.rows[0]);
    }

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message: 'Order created. Complete UPI payment to proceed.',
      data: formatStudentOrder(orderRow, insertedItems, true),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error placing canteen order:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to place order' });
  } finally {
    client.release();
  }
};

export const getMyOrders = async (req, res) => {
  try {
    const userId = req.user.id;
    const ordersRes = await pool.query(
      'SELECT * FROM public.orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
      [userId]
    );

    if (ordersRes.rows.length === 0) {
      return res.json({ success: true, data: [] });
    }

    const orderIds = ordersRes.rows.map((o) => o.id);
    const itemsRes = await pool.query(
      'SELECT * FROM public.order_items WHERE order_id = ANY($1::uuid[]) ORDER BY created_at ASC',
      [orderIds]
    );

    const itemsByOrder = new Map();
    for (const row of itemsRes.rows) {
      if (!itemsByOrder.has(row.order_id)) {
        itemsByOrder.set(row.order_id, []);
      }
      itemsByOrder.get(row.order_id).push(row);
    }

    const data = ordersRes.rows.map((orderRow) =>
      formatStudentOrder(
        orderRow,
        itemsByOrder.get(orderRow.id) || [],
        orderRow.status === 'pending_payment'
      )
    );

    return res.json({ success: true, data });
  } catch (err) {
    console.error('Error fetching student orders:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to load your orders' });
  }
};

export const getMyOrderById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid order ID format' });
    }

    const orderRes = await pool.query('SELECT * FROM public.orders WHERE id = $1 LIMIT 1', [id]);
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const orderRow = orderRes.rows[0];
    if (orderRow.user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You are not authorized to view this order' });
    }

    const itemsRes = await pool.query(
      'SELECT * FROM public.order_items WHERE order_id = $1 ORDER BY created_at ASC',
      [id]
    );

    return res.json({
      success: true,
      data: formatStudentOrder(orderRow, itemsRes.rows, true),
    });
  } catch (err) {
    console.error('Error fetching order details:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to load order details' });
  }
};

export const submitPaymentConfirmation = async (req, res) => {
  const { id } = req.params;
  if (!isValidUuid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid order ID format' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orderRes = await client.query('SELECT * FROM public.orders WHERE id = $1 FOR UPDATE', [id]);
    if (orderRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const orderRow = orderRes.rows[0];
    if (orderRow.user_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ success: false, message: 'You are not authorized to update this order' });
    }

    if (orderRow.status === 'payment_verification_pending' || orderRow.payment_status === 'verification_pending') {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        message: 'Your payment confirmation request has already been submitted and is awaiting verification.',
      });
    }

    if (orderRow.status !== 'pending_payment' || orderRow.payment_status !== 'pending') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `Cannot submit payment confirmation for an order in status "${orderRow.status}"`,
      });
    }

    // Student confirmation NEVER verifies or confirms payment; it strictly requests manual admin verification.
    const updatedRes = await client.query(
      `UPDATE public.orders
       SET status = 'payment_verification_pending',
           payment_status = 'verification_pending',
           payment_requested_at = COALESCE(payment_requested_at, NOW()),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id]
    );

    const itemsRes = await client.query(
      'SELECT * FROM public.order_items WHERE order_id = $1 ORDER BY created_at ASC',
      [id]
    );

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: 'Your payment confirmation request has been submitted. The canteen will verify your payment shortly.',
      data: formatStudentOrder(updatedRes.rows[0], itemsRes.rows, true),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error submitting payment confirmation:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to submit payment confirmation request' });
  } finally {
    client.release();
  }
};

export const cancelMyOrder = async (req, res) => {
  const { id } = req.params;
  if (!isValidUuid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid order ID format' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orderRes = await client.query('SELECT * FROM public.orders WHERE id = $1 FOR UPDATE', [id]);
    if (orderRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const orderRow = orderRes.rows[0];
    if (orderRow.user_id !== req.user.id) {
      await client.query('ROLLBACK');
      return res.status(403).json({ success: false, message: 'You are not authorized to cancel this order' });
    }

    if (orderRow.status !== 'pending_payment') {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: 'Only unpaid pending orders can be cancelled by the student',
      });
    }

    const updatedRes = await client.query(
      `UPDATE public.orders
       SET status = 'cancelled',
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id]
    );

    const itemsRes = await client.query(
      'SELECT * FROM public.order_items WHERE order_id = $1 ORDER BY created_at ASC',
      [id]
    );

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: 'Order cancelled',
      data: formatStudentOrder(updatedRes.rows[0], itemsRes.rows, false),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error cancelling order:', err.message);
    return res.status(500).json({ success: false, message: 'Failed to cancel order' });
  } finally {
    client.release();
  }
};
