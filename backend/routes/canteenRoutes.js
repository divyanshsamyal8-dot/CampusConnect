import { Router } from 'express';
import {
  cancelMyOrder,
  getMenu,
  getMyOrderById,
  getMyOrders,
  placeOrder,
  submitPaymentConfirmation,
} from '../controllers/canteenController.js';
import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// Public menu
router.get('/menu', getMenu);

// Student order & UPI payment workflow (authenticated student only)
router.post('/order', authenticateUser, placeOrder);
router.get('/orders', authenticateUser, getMyOrders);
router.get('/orders/:id', authenticateUser, getMyOrderById);
router.post('/orders/:id/payment-submitted', authenticateUser, submitPaymentConfirmation);
router.post('/orders/:id/cancel', authenticateUser, cancelMyOrder);

export default router;
