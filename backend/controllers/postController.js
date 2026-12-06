import { pool } from '../config/db.js';
import { ensureProfile } from '../middleware/authMiddleware.js';

function formatPostTime(date) {
  const d = new Date(date);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatPostDate(date) {
  const d = new Date(date);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return 'Today';
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

const AVATAR_PALETTE = ['#EA580C', '#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#D97706'];
function pickAvatarColor(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function sanitizeImages(rawImages) {
  if (!Array.isArray(rawImages)) return [];
  return rawImages
    .slice(0, 6)
    .filter((img) => img && typeof img.url === 'string' && /^https?:\/\//i.test(img.url))
    .map((img) => ({
      url: img.url.trim(),
      path: typeof img.path === 'string' ? img.path.trim() : '',
      name: typeof img.name === 'string' ? img.name.trim().slice(0, 120) : 'image',
      mimeType: typeof img.mimeType === 'string' ? img.mimeType : 'image/jpeg',
      size: Number(img.size) || 0,
    }));
}

/**
 * Get all posts with search, tag filtering, like status, saved status, and image attachments
 */
export const getPosts = async (req, res) => {
  try {
    const { search, tag, savedOnly } = req.query;
    const currentUserId = req.user ? req.user.id : null;

    let query = `
      SELECT 
        p.id,
        p.content AS text,
        p.tag,
        COALESCE(p.images, '[]'::jsonb) AS images,
        p.is_anonymous AS "isAnon",
        p.likes_count AS likes,
        p.comments_count AS comments,
        p.created_at,
        CASE 
          WHEN p.is_anonymous THEN NULL 
          ELSE pr.id 
        END AS "authorId",
        CASE 
          WHEN p.is_anonymous THEN 'Anonymous Student' 
          ELSE pr.full_name 
        END AS author,
        CASE 
          WHEN p.is_anonymous THEN '' 
          ELSE pr.roll_number 
        END AS "authorRoll",
        CASE 
          WHEN p.is_anonymous THEN 'A' 
          ELSE UPPER(LEFT(pr.full_name, 1)) 
        END AS "authorInitial",
        CASE 
          WHEN p.is_anonymous THEN NULL 
          ELSE pr.avatar_url 
        END AS "avatarUrl",
        CASE 
          WHEN $1::uuid IS NOT NULL AND pl.user_id IS NOT NULL THEN true 
          ELSE false 
        END AS liked,
        CASE 
          WHEN $1::uuid IS NOT NULL AND sp.user_id IS NOT NULL THEN true 
          ELSE false 
        END AS saved,
        CASE 
          WHEN $1::uuid IS NOT NULL AND p.user_id = $1::uuid THEN true 
          ELSE false 
        END AS "isOwnPost"
      FROM public.posts p
      JOIN public.profiles pr ON p.user_id = pr.id
      LEFT JOIN public.post_likes pl ON pl.post_id = p.id AND pl.user_id = $1::uuid
      LEFT JOIN public.saved_posts sp ON sp.post_id = p.id AND sp.user_id = $1::uuid
      WHERE 1=1
    `;

    const values = [currentUserId];
    let idx = 2;

    if (savedOnly === 'true') {
      if (!currentUserId) {
        return res.json({ success: true, count: 0, data: [] });
      }
      query += ` AND sp.user_id IS NOT NULL`;
    }

    if (search && search.trim()) {
      query += ` AND (p.content ILIKE $${idx} OR p.tag ILIKE $${idx} OR (NOT p.is_anonymous AND (pr.full_name ILIKE $${idx} OR pr.roll_number ILIKE $${idx})))`;
      values.push(`%${search.trim()}%`);
      idx++;
    }

    if (tag && tag.trim()) {
      query += ` AND p.tag = $${idx}`;
      values.push(tag.trim());
      idx++;
    }

    query += ` ORDER BY p.created_at DESC;`;

    const result = await pool.query(query, values);

    const posts = result.rows.map((row) => ({
      ...row,
      images: Array.isArray(row.images) ? row.images : [],
      avatarColor: row.isAnon ? '#78716C' : pickAvatarColor(row.authorRoll || row.author || ''),
      time: formatPostTime(row.created_at),
      date: formatPostDate(row.created_at),
    }));

    res.json({ success: true, count: posts.length, data: posts });
  } catch (error) {
    console.error('Error fetching posts:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch posts' });
  }
};

/**
 * Get saved posts for authenticated user
 */
export const getSavedPosts = async (req, res) => {
  req.query.savedOnly = 'true';
  return getPosts(req, res);
};

/**
 * Toggle save/bookmark on a post
 */
export const toggleSavePost = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const postCheck = await pool.query('SELECT id FROM public.posts WHERE id = $1', [id]);
    if (postCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const existing = await pool.query(
      'SELECT id FROM public.saved_posts WHERE post_id = $1 AND user_id = $2',
      [id, userId]
    );

    let saved = false;
    if (existing.rows.length > 0) {
      await pool.query('DELETE FROM public.saved_posts WHERE post_id = $1 AND user_id = $2', [id, userId]);
      saved = false;
    } else {
      await pool.query('INSERT INTO public.saved_posts (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        id,
        userId,
      ]);
      saved = true;
    }

    res.json({ success: true, data: { id, saved } });
  } catch (error) {
    console.error('Error toggling saved post:', error.message);
    res.status(500).json({ success: false, message: 'Failed to save post' });
  }
};

/**
 * Create a new post (text, images, or both)
 */
export const createPost = async (req, res) => {
  try {
    const { text, tag, isAnon, images } = req.body;
    const userId = req.user.id;
    const cleanText = typeof text === 'string' ? text.trim() : '';
    const cleanImages = sanitizeImages(images);

    if (!cleanText && cleanImages.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Post must contain text or at least one image',
      });
    }

    const profile = req.profile || (await ensureProfile(req.user));

    const result = await pool.query(
      `INSERT INTO public.posts (user_id, content, tag, is_anonymous, images)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING *;`,
      [userId, cleanText, tag || '', Boolean(isAnon), JSON.stringify(cleanImages)]
    );

    const newPost = result.rows[0];
    const isAnonymous = Boolean(newPost.is_anonymous);

    const formatted = {
      id: newPost.id,
      text: newPost.content,
      tag: newPost.tag,
      images: Array.isArray(newPost.images) ? newPost.images : cleanImages,
      isAnon: isAnonymous,
      likes: newPost.likes_count || 0,
      liked: false,
      saved: false,
      comments: newPost.comments_count || 0,
      authorId: isAnonymous ? null : profile.id,
      author: isAnonymous ? 'Anonymous Student' : profile.full_name,
      authorRoll: isAnonymous ? '' : profile.roll_number,
      authorInitial: isAnonymous ? 'A' : profile.full_name ? profile.full_name.charAt(0).toUpperCase() : 'S',
      avatarUrl: isAnonymous ? null : profile.avatar_url || null,
      avatarColor: isAnonymous ? '#78716C' : pickAvatarColor(profile.roll_number || profile.full_name || ''),
      isOwnPost: true,
      time: formatPostTime(newPost.created_at),
      date: formatPostDate(newPost.created_at),
      created_at: newPost.created_at,
    };

    res.status(201).json({ success: true, data: formatted });
  } catch (error) {
    console.error('Error creating post:', error.message);
    res.status(500).json({ success: false, message: 'Failed to create post' });
  }
};

/**
 * Toggle like on a post
 */
export const likePost = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const postCheck = await pool.query('SELECT id, likes_count FROM public.posts WHERE id = $1', [id]);
    if (postCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const existingLike = await pool.query(
      'SELECT 1 FROM public.post_likes WHERE post_id = $1 AND user_id = $2',
      [id, userId]
    );

    let liked = false;
    let newLikes = postCheck.rows[0].likes_count;

    if (existingLike.rows.length > 0) {
      await pool.query('DELETE FROM public.post_likes WHERE post_id = $1 AND user_id = $2', [id, userId]);
      const upd = await pool.query(
        'UPDATE public.posts SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = $1 RETURNING likes_count',
        [id]
      );
      liked = false;
      newLikes = upd.rows[0].likes_count;
    } else {
      await pool.query('INSERT INTO public.post_likes (post_id, user_id) VALUES ($1, $2)', [id, userId]);
      const upd = await pool.query(
        'UPDATE public.posts SET likes_count = likes_count + 1 WHERE id = $1 RETURNING likes_count',
        [id]
      );
      liked = true;
      newLikes = upd.rows[0].likes_count;
    }

    res.json({
      success: true,
      data: {
        id,
        liked,
        likes: newLikes,
      },
    });
  } catch (error) {
    console.error('Error toggling post like:', error.message);
    res.status(500).json({ success: false, message: 'Failed to toggle like' });
  }
};

/**
 * Delete own post
 */
export const deletePost = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const result = await pool.query(
      'DELETE FROM public.posts WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Post not found or you do not have permission to delete it',
      });
    }

    res.json({ success: true, message: 'Post deleted successfully', id });
  } catch (error) {
    console.error('Error deleting post:', error.message);
    res.status(500).json({ success: false, message: 'Failed to delete post' });
  }
};

/**
 * Get comments for a post
 */
export const getComments = async (req, res) => {
  try {
    const { id } = req.params;
    const currentUserId = req.user ? req.user.id : null;

    const query = `
      SELECT 
        c.id,
        c.post_id,
        c.parent_comment_id AS "parentCommentId",
        c.content AS text,
        c.is_anonymous AS "isAnon",
        c.created_at,
        CASE 
          WHEN c.is_anonymous THEN 'Anonymous Student' 
          ELSE pr.full_name 
        END AS author,
        CASE 
          WHEN c.is_anonymous THEN '' 
          ELSE pr.roll_number 
        END AS "authorRoll",
        CASE 
          WHEN c.is_anonymous THEN 'A' 
          ELSE UPPER(LEFT(pr.full_name, 1)) 
        END AS "authorInitial",
        CASE 
          WHEN c.is_anonymous THEN NULL 
          ELSE pr.avatar_url 
        END AS "avatarUrl",
        CASE 
          WHEN $1::uuid IS NOT NULL AND cl.user_id IS NOT NULL THEN true 
          ELSE false 
        END AS liked,
        (SELECT COUNT(*)::int FROM public.comment_likes WHERE comment_id = c.id) AS likes
      FROM public.comments c
      JOIN public.profiles pr ON c.user_id = pr.id
      LEFT JOIN public.comment_likes cl ON cl.comment_id = c.id AND cl.user_id = $1::uuid
      WHERE c.post_id = $2
      ORDER BY c.created_at ASC;
    `;

    const result = await pool.query(query, [currentUserId, id]);

    const rawComments = result.rows.map((row) => ({
      ...row,
      avatarColor: row.isAnon ? '#78716C' : pickAvatarColor(row.authorRoll || row.author || ''),
      time: formatPostTime(row.created_at),
      replies: [],
      isReply: Boolean(row.parentCommentId),
      showReplies: false,
    }));

    const commentMap = {};
    const topLevel = [];

    rawComments.forEach((c) => {
      commentMap[c.id] = c;
    });

    rawComments.forEach((c) => {
      if (c.parentCommentId && commentMap[c.parentCommentId]) {
        commentMap[c.parentCommentId].replies.push(c);
      } else {
        topLevel.push(c);
      }
    });

    res.json({ success: true, data: topLevel });
  } catch (error) {
    console.error('Error fetching comments:', error.message);
    res.status(500).json({ success: false, message: 'Failed to fetch comments' });
  }
};

/**
 * Add a comment or reply
 */
export const addComment = async (req, res) => {
  try {
    const { id } = req.params;
    const { text, parentCommentId, isAnon } = req.body;
    const userId = req.user.id;

    if (!text || !text.trim()) {
      return res.status(400).json({ success: false, message: 'Text is required for a comment' });
    }

    const profile = req.profile || (await ensureProfile(req.user));

    const postCheck = await pool.query('SELECT id FROM public.posts WHERE id = $1', [id]);
    if (postCheck.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    const result = await pool.query(
      `INSERT INTO public.comments (post_id, user_id, content, parent_comment_id, is_anonymous)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *;`,
      [id, userId, text.trim(), parentCommentId || null, Boolean(isAnon)]
    );

    await pool.query('UPDATE public.posts SET comments_count = comments_count + 1 WHERE id = $1', [id]);

    const newComment = result.rows[0];
    const isAnonymous = Boolean(newComment.is_anonymous);

    const formatted = {
      id: newComment.id,
      postId: newComment.post_id,
      parentCommentId: newComment.parent_comment_id,
      text: newComment.content,
      isAnon: isAnonymous,
      author: isAnonymous ? 'Anonymous Student' : profile.full_name,
      authorRoll: isAnonymous ? '' : profile.roll_number,
      authorInitial: isAnonymous ? 'A' : profile.full_name ? profile.full_name.charAt(0).toUpperCase() : 'S',
      avatarUrl: isAnonymous ? null : profile.avatar_url || null,
      avatarColor: isAnonymous ? '#78716C' : pickAvatarColor(profile.roll_number || profile.full_name || ''),
      likes: 0,
      liked: false,
      replies: [],
      isReply: Boolean(newComment.parent_comment_id),
      showReplies: false,
      time: formatPostTime(newComment.created_at),
      created_at: newComment.created_at,
    };

    res.status(201).json({ success: true, data: formatted });
  } catch (error) {
    console.error('Error adding comment:', error.message);
    res.status(500).json({ success: false, message: 'Failed to add comment' });
  }
};

/**
 * Toggle like on comment
 */
export const likeComment = async (req, res) => {
  try {
    const { commentId } = req.params;
    const userId = req.user.id;

    const existing = await pool.query(
      'SELECT 1 FROM public.comment_likes WHERE comment_id = $1 AND user_id = $2',
      [commentId, userId]
    );

    let liked = false;
    if (existing.rows.length > 0) {
      await pool.query('DELETE FROM public.comment_likes WHERE comment_id = $1 AND user_id = $2', [
        commentId,
        userId,
      ]);
      liked = false;
    } else {
      await pool.query('INSERT INTO public.comment_likes (comment_id, user_id) VALUES ($1, $2)', [
        commentId,
        userId,
      ]);
      liked = true;
    }

    const countRes = await pool.query(
      'SELECT COUNT(*)::int AS count FROM public.comment_likes WHERE comment_id = $1',
      [commentId]
    );
    const likes = countRes.rows[0].count;

    res.json({ success: true, data: { commentId, liked, likes } });
  } catch (error) {
    console.error('Error toggling comment like:', error.message);
    res.status(500).json({ success: false, message: 'Failed to toggle comment like' });
  }
};
