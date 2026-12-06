import { Router } from 'express';
import {
  getCommunities,
  createCommunity,
  joinCommunity,
  leaveCommunity,
  deleteCommunity,
  getCommunityMembers,
  getCommunityMessages,
  sendCommunityMessage,
} from '../controllers/communityController.js';
import { authenticateUser, optionalAuthenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', optionalAuthenticateUser, getCommunities);
router.post('/', authenticateUser, createCommunity);
router.post('/:name/join', authenticateUser, joinCommunity);
router.post('/:name/leave', authenticateUser, leaveCommunity);
router.delete('/:name', authenticateUser, deleteCommunity);
router.get('/:name/members', authenticateUser, getCommunityMembers);
router.get('/:name/messages', authenticateUser, getCommunityMessages);
router.post('/:name/messages', authenticateUser, sendCommunityMessage);

export default router;
