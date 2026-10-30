import { Router } from 'express';
import { getMenu, placeOrder } from '../controllers/canteenController.js';

import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// Public menu
router.get('/menu', getMenu);

// Login required to place an order
router.post('/order', authenticateUser, placeOrder);

export default router;