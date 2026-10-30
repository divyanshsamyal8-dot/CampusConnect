import { pool } from '../config/db.js';

export const getMenu = async (req, res) => {
  try {
    const { category } = req.query;
    let query = 'SELECT id, name, description, category, price, image_url, is_available FROM public.menu_items WHERE is_available = true';
    let params = [];

    if (category && category !== 'all') {
      query += ' AND category = $1';
      params.push(category);
    }

    query += ' ORDER BY category, name';
    const result = await pool.query(query, params);

    // Map to client-friendly format matching frontend (n: name, p: price, icon: image_url)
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

export const placeOrder = async (req, res) => {
  try {
    const { items, total } = req.body;
    if (!items || !items.length) {
      return res.status(400).json({ success: false, message: 'Cart items cannot be empty' });
    }

    const orderId = 'ORD' + Math.floor(1000 + Math.random() * 9000);
    const userId = req.user?.id || null;

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      data: {
        orderId,
        total: parseFloat(total || 0),
        status: 'received',
        estimatedMinutes: 15,
        placedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('Error placing order:', err.message);
    res.status(500).json({ success: false, message: 'Failed to place order' });
  }
};
