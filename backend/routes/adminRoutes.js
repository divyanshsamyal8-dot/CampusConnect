import { Router } from 'express';
import {
  getAdminOverview,
  getAdminMenuItems,
  createMenuItem,
  updateMenuItem,
  deleteMenuItem,
  getAdminEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  getAdminAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getAdminOrders,
  confirmOrderPayment,
  rejectOrderPayment,
  updateOrderStatus,
} from '../controllers/adminController.js';
import { authenticateUser, requireAdmin } from '../middleware/authMiddleware.js';

const router = Router();

// Protect ALL admin routes with authenticateUser + requireAdmin
router.use(authenticateUser);
router.use(requireAdmin);

// Overview
router.get('/overview', getAdminOverview);

// Canteen CRUD
router.get('/canteen', getAdminMenuItems);
router.post('/canteen', createMenuItem);
router.put('/canteen/:id', updateMenuItem);
router.delete('/canteen/:id', deleteMenuItem);

// Canteen Orders & UPI Payment Verification
router.get('/orders', getAdminOrders);
router.post('/orders/:id/confirm-payment', confirmOrderPayment);
router.post('/orders/:id/reject-payment', rejectOrderPayment);
router.patch('/orders/:id/status', updateOrderStatus);

// Events CRUD
router.get('/events', getAdminEvents);
router.post('/events', createEvent);
router.put('/events/:id', updateEvent);
router.delete('/events/:id', deleteEvent);

// Announcements CRUD
router.get('/announcements', getAdminAnnouncements);
router.post('/announcements', createAnnouncement);
router.put('/announcements/:id', updateAnnouncement);
router.delete('/announcements/:id', deleteAnnouncement);

export default router;
