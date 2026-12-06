import { Router } from 'express';
import {
  validateRegistration,
  getMyProfile,
  updateMyProfile,
  searchUsers,
} from '../controllers/authController.js';
import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// Public: pre-registration validation for @mietjammu.in email & roll format
router.post('/validate', validateRegistration);

// Protected: current authenticated profile, update, and user directory search
router.get('/me', authenticateUser, getMyProfile);
router.put('/me', authenticateUser, updateMyProfile);
router.get('/users', authenticateUser, searchUsers);

export default router;
