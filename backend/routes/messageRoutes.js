import { Router } from 'express';
import {
  getConversations,
  createOrGetConversation,
  getConversationMessages,
  sendMessageToConversation,
  markConversationRead,
  signConversationAttachment,
  getDirectMessages,
  sendDirectMessage,
} from '../controllers/messageController.js';
import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// All direct messaging routes require an authenticated session
router.use(authenticateUser);

// Conversation-based DM API
router.get('/conversations', getConversations);
router.post('/conversations', createOrGetConversation);
router.get('/conversations/:conversationId/messages', getConversationMessages);
router.post('/conversations/:conversationId/messages', sendMessageToConversation);
router.post('/conversations/:conversationId/read', markConversationRead);
router.post('/conversations/:conversationId/attachments/sign', signConversationAttachment);

// Legacy roll-number compatibility routes (backed by same secure conversation DB logic)
router.get('/:rollNumber', getDirectMessages);
router.post('/:rollNumber', sendDirectMessage);

export default router;
