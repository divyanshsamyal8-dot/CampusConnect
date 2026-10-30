import { Router } from 'express';
import { getEvents, rsvpEvent } from '../controllers/eventController.js';
import { optionalAuthenticateUser } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', optionalAuthenticateUser, getEvents);
router.post('/:id/rsvp', optionalAuthenticateUser, rsvpEvent);

export default router;
