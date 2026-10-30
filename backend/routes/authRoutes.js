import { Router } from 'express';
import {
  validateRegistration,
  getMyProfile,
  updateMyProfile,
} from '../controllers/authController.js';
import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// Public: pre-registration validation for @mietjammu.in email & roll format
router.post('/validate', validateRegistration);

// Protected: get current authenticated profile & update
router.get('/me', authenticateUser, getMyProfile);
router.put('/me', authenticateUser, updateMyProfile);

export default router;
