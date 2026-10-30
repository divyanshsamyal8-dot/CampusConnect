import { Router } from 'express';
import {
  getFriends,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriend,
} from '../controllers/friendController.js';

import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// Login required for all friend operations
router.get('/', authenticateUser, getFriends);
router.post('/request', authenticateUser, sendFriendRequest);
router.post('/accept', authenticateUser, acceptFriendRequest);
router.post('/decline', authenticateUser, declineFriendRequest);
router.delete('/:rollNumber', authenticateUser, removeFriend);

export default router;