import { Router } from 'express';
import { submitSupportTicket } from '../controllers/supportController.js';

import { authenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

// Login required to submit a support ticket
router.post('/', authenticateUser, submitSupportTicket);

export default router;