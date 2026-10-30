import { Router } from 'express';
import {
  getDirectMessages,
  sendDirectMessage,
} from '../controllers/messageController.js';

import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// Login required for all direct message operations
router.get('/:rollNumber', authenticateUser, getDirectMessages);
router.post('/:rollNumber', authenticateUser, sendDirectMessage);

export default router;