import { Router } from 'express';
import {
  getCommunities,
  createCommunity,
  getCommunityMessages,
  sendCommunityMessage,
} from '../controllers/communityController.js';

import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// Public community discovery
router.get('/', getCommunities);

// Login required
router.post('/', authenticateUser, createCommunity);
router.get('/:name/messages', authenticateUser, getCommunityMessages);
router.post('/:name/messages', authenticateUser, sendCommunityMessage);

export default router;