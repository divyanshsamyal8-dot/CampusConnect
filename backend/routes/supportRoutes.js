import { Router } from 'express';
import { submitSupportTicket, getMySupportTickets } from '../controllers/supportController.js';
import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/mine', authenticateUser, getMySupportTickets);
router.post('/', authenticateUser, submitSupportTicket);

export default router;
