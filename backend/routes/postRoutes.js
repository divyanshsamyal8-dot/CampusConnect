import { Router } from 'express';
import {
  getPosts,
  getSavedPosts,
  toggleSavePost,
  createPost,
  likePost,
  deletePost,
  getComments,
  addComment,
  likeComment,
} from '../controllers/postController.js';
import {
  authenticateUser,
  optionalAuthenticateUser,
} from '../middleware/authMiddleware.js';

const router = Router();

// Feed & comments with optional user context for like/save flags
router.get('/', optionalAuthenticateUser, getPosts);
router.get('/saved', authenticateUser, getSavedPosts);
router.get('/:id/comments', optionalAuthenticateUser, getComments);

// Actions requiring authentication
router.post('/', authenticateUser, createPost);
router.delete('/:id', authenticateUser, deletePost);
router.post('/:id/like', authenticateUser, likePost);
router.post('/:id/save', authenticateUser, toggleSavePost);
router.post('/:id/comments', authenticateUser, addComment);
router.post('/comments/:commentId/like', authenticateUser, likeComment);

export default router;
