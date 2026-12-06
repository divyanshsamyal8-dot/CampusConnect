import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import {
  canteenMenu,
  sampleEvents,
  sampleAnnouncements,
} from '../data/demoData';
import {
  validateRollNumber,
  loadFromStorage,
  saveToStorage,
} from '../utils/helpers';

const API_URL = import.meta.env.DEV ? '/api' : (import.meta.env.VITE_API_URL || '/api');

const AppContext = createContext();

function getInitialTheme() {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
  }
  try {
    const saved = localStorage.getItem('campusConnectTheme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch (_) {}
  return 'light';
}

export function AppProvider({ children }) {
  // ----------------------------------------------------
  // 0. THEME & TOAST NOTIFICATIONS
  // ----------------------------------------------------
  const [theme, setTheme] = useState(getInitialTheme);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem('campusConnectTheme', theme);
    } catch (_) {}
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'info', duration = 3500) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
  }, []);

  // ----------------------------------------------------
  // 1. SUPABASE AUTH & USER SESSION
  // ----------------------------------------------------
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const lastUserIdRef = useRef(null);

  const emptyUser = useCallback(
    () => ({
      id: null,
      name: 'Student',
      rollNumber: '',
      email: '',
      avatarUrl: null,
      avatarColor: '#EA580C',
      bio: '',
      department: '',
      yearOfStudy: '',
      role: 'student',
    }),
    []
  );

  const [currentUser, setCurrentUser] = useState(() =>
    loadFromStorage('campusConnectUser', emptyUser())
  );

  // User-scoped states (NEVER leaked across account switches)
  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [dmLoading, setDmLoading] = useState(false);

  const clearUserScopedState = useCallback(() => {
    setFriends([]);
    setFriendRequests([]);
    setOutgoingRequests([]);
    setConversations([]);
    setActiveConversationId(null);
    setMessagesByConv({});
    setCommunitiesList([]);
    setDiscoveryPool([]);
    setJoinedCommunities([]);
    setMyCommunities([]);
    setGroupChats({});
    setCommunityMembers({});
    setCurrentGroup('');
    localStorage.removeItem('campusConnectFriends');
    localStorage.removeItem('campusConnectFriendRequests');
    try {
      sessionStorage.removeItem('campusConnectActiveCommunity');
    } catch (_) {}
  }, []);

  const fetchProfile = useCallback(async (user, accessToken) => {
    if (!user) return;
    try {
      const res = await fetch(`${API_URL}/auth/me`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const data = await res.json();
      if (data.success && data.data) {
        const p = data.data;
        const updated = {
          id: p.id,
          name: p.name || 'Student',
          rollNumber: p.rollNumber || '',
          email: p.email || user.email || '',
          avatarUrl: p.avatarUrl || null,
          avatarColor: '#EA580C',
          bio: p.bio || '',
          department: p.department || '',
          yearOfStudy: p.yearOfStudy || '',
          role: p.role || (user.email === 'campusconnect@mietjammu.in' ? 'admin' : 'student'),
        };
        setCurrentUser(updated);
        saveToStorage('campusConnectUser', updated);
      }
    } catch (err) {
      console.warn('Could not fetch server profile, using session metadata:', err.message);
      const meta = user.user_metadata || {};
      const fallback = {
        id: user.id,
        name: meta.full_name || meta.name || 'Student',
        rollNumber: meta.roll_number || '',
        email: user.email || '',
        avatarUrl: meta.avatar_url || null,
        avatarColor: '#EA580C',
        bio: '',
        department: '',
        yearOfStudy: '',
        role: meta.role || (user.email === 'campusconnect@mietjammu.in' ? 'admin' : 'student'),
      };
      setCurrentUser(fallback);
      saveToStorage('campusConnectUser', fallback);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      const newUid = currentSession?.user?.id || null;
      if (lastUserIdRef.current && lastUserIdRef.current !== newUid) {
        clearUserScopedState();
      }
      lastUserIdRef.current = newUid;
      if (currentSession?.user) {
        fetchProfile(currentSession.user, currentSession.access_token);
      }
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      const newUid = currentSession?.user?.id || null;
      if (lastUserIdRef.current !== newUid) {
        clearUserScopedState();
      }
      lastUserIdRef.current = newUid;
      setSession(currentSession);
      if (currentSession?.user) {
        fetchProfile(currentSession.user, currentSession.access_token);
      } else {
        setCurrentUser(emptyUser());
      }
      setAuthLoading(false);
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, [fetchProfile, clearUserScopedState, emptyUser]);

  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (!error && data?.session) {
      clearUserScopedState();
      setSession(data.session);
      const user = data.session.user;
      lastUserIdRef.current = user.id;
      const meta = user.user_metadata || {};
      const updated = {
        id: user.id,
        name: meta.full_name || meta.name || 'Student',
        rollNumber: meta.roll_number || '',
        email: user.email || '',
        avatarUrl: meta.avatar_url || null,
        avatarColor: '#EA580C',
        bio: '',
        department: '',
        yearOfStudy: '',
        role: user.email === 'campusconnect@mietjammu.in' ? 'admin' : 'student',
      };
      setCurrentUser(updated);
      saveToStorage('campusConnectUser', updated);
      fetchProfile(user, data.session.access_token);
    }
    return { data, error };
  };

  const signup = async ({ fullName, rollNumber, email, password }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          roll_number: rollNumber,
        },
      },
    });

    if (error) return { data: null, error };

    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        data: null,
        error: { message: 'An account with this email address already exists. Please sign in instead.' },
      };
    }

    let activeSession = data?.session || null;
    if (!activeSession) {
      const loginRes = await supabase.auth.signInWithPassword({ email, password });
      if (loginRes.error) return { data: null, error: loginRes.error };
      activeSession = loginRes.data?.session || null;
    }

    if (activeSession) {
      clearUserScopedState();
      setSession(activeSession);
      lastUserIdRef.current = activeSession.user.id;
      const updated = {
        id: activeSession.user.id,
        name: fullName,
        rollNumber,
        email,
        avatarUrl: null,
        avatarColor: '#EA580C',
        bio: '',
        department: '',
        yearOfStudy: '',
        role: email === 'campusconnect@mietjammu.in' ? 'admin' : 'student',
      };
      setCurrentUser(updated);
      saveToStorage('campusConnectUser', updated);
      fetchProfile(activeSession.user, activeSession.access_token);
    }

    return { data, error: null };
  };

  const logout = async () => {
    await supabase.auth.signOut();
    clearUserScopedState();
    lastUserIdRef.current = null;
    setSession(null);
    setCurrentUser(emptyUser());
    localStorage.removeItem('campusConnectUser');
  };

  /**
   * Supports either updateUserProfile({ name, rollNumber, avatarUrl, bio, department, yearOfStudy })
   * or legacy updateUserProfile(name, rollNumber)
   */
  const updateUserProfile = async (arg1, arg2) => {
    const payload =
      typeof arg1 === 'object' && arg1 !== null
        ? arg1
        : { name: arg1, rollNumber: arg2 };

    const token = session?.access_token;
    if (!token) {
      return { success: false, message: 'Not authenticated' };
    }

    try {
      const res = await fetch(`${API_URL}/auth/me`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || 'Failed to update profile');
      }

      const p = result.data;
      setCurrentUser((prev) => {
        const updated = {
          ...prev,
          name: p.name ?? prev.name,
          rollNumber: p.rollNumber ?? prev.rollNumber,
          avatarUrl: p.avatarUrl !== undefined ? p.avatarUrl : prev.avatarUrl,
          bio: p.bio ?? prev.bio,
          department: p.department ?? prev.department,
          yearOfStudy: p.yearOfStudy ?? prev.yearOfStudy,
        };
        saveToStorage('campusConnectUser', updated);
        return updated;
      });

      // Propagate new avatar/name across user's visible posts in memory immediately
      setPosts((prev) =>
        prev.map((post) =>
          post.isOwnPost && !post.isAnon
            ? {
                ...post,
                author: p.name ?? post.author,
                authorRoll: p.rollNumber ?? post.authorRoll,
                avatarUrl: p.avatarUrl !== undefined ? p.avatarUrl : post.avatarUrl,
                authorInitial: (p.name || post.author || 'S').charAt(0).toUpperCase(),
              }
            : post
        )
      );

      return { success: true, data: p };
    } catch (err) {
      console.error('Failed to update profile:', err);
      return { success: false, message: err.message };
    }
  };

  const searchStudents = useCallback(
    async (query = '') => {
      const token = session?.access_token;
      if (!token) return [];
      try {
        const res = await fetch(`${API_URL}/auth/users?q=${encodeURIComponent(query)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        return data.success && Array.isArray(data.data) ? data.data : [];
      } catch (err) {
        console.warn('Error searching students:', err.message);
        return [];
      }
    },
    [session]
  );

  // ----------------------------------------------------
  // 2. GLOBAL FEED, POSTS, IMAGES & SAVED POSTS
  // ----------------------------------------------------
  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [comments, setComments] = useState({});
  const [searchQuery, setSearchQuery] = useState('');

  const fetchPosts = useCallback(async () => {
    try {
      setPostsLoading(true);
      const token = session?.access_token;
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      const response = await fetch(`${API_URL}/posts`, { headers });
      if (!response.ok) throw new Error('Failed to fetch posts');

      const result = await response.json();
      if (result.success && Array.isArray(result.data)) {
        setPosts(result.data);
      }
    } catch (error) {
      console.error('Error fetching posts:', error);
    } finally {
      setPostsLoading(false);
    }
  }, [session]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const addPost = async ({ text, tag, isAnon, images = [] }) => {
    const cleanText = (text || '').trim();
    const cleanImages = Array.isArray(images) ? images : [];

    if (!cleanText && cleanImages.length === 0) {
      showToast('Please write something or attach an image to post.', 'error');
      return false;
    }

    const token = session?.access_token;
    if (!token) {
      showToast('Please sign in to publish a post.', 'error');
      return false;
    }

    try {
      const response = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          text: cleanText,
          tag: tag || '',
          isAnon: Boolean(isAnon),
          images: cleanImages,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to create post');
      }

      const newPost = result.data;
      setPosts((prev) => [newPost, ...prev]);
      setComments((prev) => ({ ...prev, [newPost.id]: [] }));
      showToast('Post published to campus feed!', 'success');
      return newPost.id;
    } catch (error) {
      console.error('Error creating post:', error);
      showToast(error.message || 'Could not publish your post.', 'error');
      return false;
    }
  };

  const likePost = async (postId) => {
    const token = session?.access_token;
    if (!token) {
      showToast('Please sign in to like posts.', 'error');
      return;
    }

    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          const liked = !p.liked;
          return { ...p, liked, likes: Math.max(0, (p.likes || 0) + (liked ? 1 : -1)) };
        }
        return p;
      })
    );

    try {
      const res = await fetch(`${API_URL}/posts/${postId}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.data) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, liked: data.data.liked, likes: data.data.likes } : p
          )
        );
      }
    } catch (err) {
      console.error('Error liking post:', err);
    }
  };

  const toggleSavePost = async (postId) => {
    const token = session?.access_token;
    if (!token) {
      showToast('Please sign in to save posts.', 'error');
      return;
    }

    // Optimistic toggle
    let nextSaved = false;
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          nextSaved = !p.saved;
          return { ...p, saved: nextSaved };
        }
        return p;
      })
    );

    try {
      const res = await fetch(`${API_URL}/posts/${postId}/save`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.data) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, saved: data.data.saved } : p))
        );
        showToast(data.data.saved ? 'Saved to your bookmarks.' : 'Removed from saved posts.', 'info');
      }
    } catch (err) {
      console.error('Error toggling save post:', err);
    }
  };

  const deletePost = async (postId) => {
    const token = session?.access_token;
    if (!token) return;
    if (!window.confirm('Are you sure you want to delete this post?')) return;

    try {
      const res = await fetch(`${API_URL}/posts/${postId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
        showToast('Post deleted.', 'info');
      } else {
        showToast(data.message || 'Could not delete post', 'error');
      }
    } catch (err) {
      console.error('Error deleting post:', err);
      showToast('Failed to delete post.', 'error');
    }
  };

  const fetchComments = useCallback(
    async (postId) => {
      try {
        const token = session?.access_token;
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`${API_URL}/posts/${postId}/comments`, { headers });
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          setComments((prev) => ({ ...prev, [postId]: data.data }));
        }
      } catch (err) {
        console.error('Error loading comments:', err);
      }
    },
    [session]
  );

  const addComment = async (postId, parentCommentId, text) => {
    if (!text || !text.trim()) {
      showToast('Please enter some text for your comment.', 'error');
      return false;
    }

    const token = session?.access_token;
    if (!token) {
      showToast('Please sign in to leave a comment.', 'error');
      return false;
    }

    try {
      const res = await fetch(`${API_URL}/posts/${postId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          text: text.trim(),
          parentCommentId: parentCommentId || null,
        }),
      });

      const data = await res.json();
      if (data.success && data.data) {
        const newComment = data.data;
        setComments((prev) => {
          const postComments = prev[postId] ? [...prev[postId]] : [];
          if (parentCommentId) {
            const insertReply = (list) =>
              list.map((c) => {
                if (c.id === parentCommentId) {
                  return {
                    ...c,
                    showReplies: true,
                    replies: [...(c.replies || []), newComment],
                  };
                }
                if (c.replies && c.replies.length > 0) {
                  return { ...c, replies: insertReply(c.replies) };
                }
                return c;
              });
            return { ...prev, [postId]: insertReply(postComments) };
          }
          return { ...prev, [postId]: [...postComments, newComment] };
        });

        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, comments: (p.comments || 0) + 1 } : p))
        );
        return newComment.id;
      }
    } catch (err) {
      console.error('Error creating comment:', err);
      showToast('Could not submit comment. Please try again.', 'error');
      return false;
    }
  };

  const likeComment = async (postId, commentId) => {
    const token = session?.access_token;
    if (!token) return;

    try {
      const res = await fetch(`${API_URL}/posts/comments/${commentId}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.data) {
        setComments((prev) => {
          const postComments = prev[postId] ? [...prev[postId]] : [];
          const updateLikes = (list) =>
            list.map((c) => {
              if (c.id === commentId) {
                return { ...c, liked: data.data.liked, likes: data.data.likes };
              }
              if (c.replies && c.replies.length > 0) {
                return { ...c, replies: updateLikes(c.replies) };
              }
              return c;
            });
          return { ...prev, [postId]: updateLikes(postComments) };
        });
      }
    } catch (err) {
      console.error('Error liking comment:', err);
    }
  };

  const toggleReplies = (postId, commentId) => {
    setComments((prev) => {
      const postComments = prev[postId] ? [...prev[postId]] : [];
      const toggle = (list) =>
        list.map((c) => {
          if (c.id === commentId) return { ...c, showReplies: !c.showReplies };
          if (c.replies && c.replies.length > 0) return { ...c, replies: toggle(c.replies) };
          return c;
        });
      return { ...prev, [postId]: toggle(postComments) };
    });
  };

  // ----------------------------------------------------
  // 3. FRIENDS & REQUESTS STATE (DATABASE-BACKED)
  // ----------------------------------------------------
  const fetchFriends = useCallback(async () => {
    const token = session?.access_token;
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/friends`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.data) {
        setFriends(data.data.friends || []);
        setFriendRequests(data.data.pendingRequests || []);
        setOutgoingRequests(data.data.outgoingRequests || []);
      }
    } catch (err) {
      console.warn('Could not load friends:', err.message);
    }
  }, [session]);

  useEffect(() => {
    if (session?.access_token) {
      fetchFriends();
    }
  }, [session, fetchFriends]);

  const getFriendshipStatus = (rollNumber, userId = null) => {
    if (!rollNumber && !userId) return 'none';
    if (
      friends.some(
        (f) => (userId && f.id === userId) || (rollNumber && f.rollNumber === rollNumber)
      )
    ) {
      return 'friends';
    }
    if (
      outgoingRequests.some(
        (req) => (userId && req.toId === userId) || (rollNumber && req.to === rollNumber)
      )
    ) {
      return 'pending';
    }
    if (
      friendRequests.some(
        (req) => (userId && req.fromId === userId) || (rollNumber && req.from === rollNumber)
      )
    ) {
      return 'request_received';
    }
    return 'none';
  };

  const sendFriendRequest = async (targetRoll, targetName = '', targetUserId = null) => {
    const token = session?.access_token;
    if (!token) {
      showToast('Please sign in to send friend requests.', 'error');
      return false;
    }

    const roll = (targetRoll || '').trim().toUpperCase();
    if (!targetUserId && !validateRollNumber(roll)) {
      showToast('Please enter a valid roll number (Format: NNNNANANNN).', 'error');
      return false;
    }

    try {
      const res = await fetch(`${API_URL}/friends/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ to: roll || undefined, targetUserId: targetUserId || undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Could not send friend request.', 'error');
        return false;
      }

      showToast(data.message || `Friend request sent to ${targetName || roll}!`, 'success');
      await fetchFriends();
      return true;
    } catch (err) {
      showToast('Failed to send friend request.', 'error');
      return false;
    }
  };

  const acceptFriendRequest = async (requestId) => {
    const token = session?.access_token;
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/friends/accept`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ requestId }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Friend request accepted!', 'success');
        await fetchFriends();
      } else {
        showToast(data.message || 'Could not accept request.', 'error');
      }
    } catch (err) {
      showToast('Failed to accept request.', 'error');
    }
  };

  const declineFriendRequest = async (requestId) => {
    const token = session?.access_token;
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/friends/decline`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ requestId }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Request removed.', 'info');
        await fetchFriends();
      }
    } catch (err) {
      showToast('Failed to decline request.', 'error');
    }
  };

  const removeFriend = async (identifier) => {
    const token = session?.access_token;
    if (!token) return;
    if (!window.confirm('Are you sure you want to remove this friend?')) return;

    try {
      const res = await fetch(`${API_URL}/friends/${encodeURIComponent(identifier)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        showToast('Friend removed.', 'info');
        await fetchFriends();
      }
    } catch (err) {
      showToast('Failed to remove friend.', 'error');
    }
  };

  // ----------------------------------------------------
  // 4. DIRECT MESSAGING STATE (DATABASE-BACKED, PRIVATE)
  // ----------------------------------------------------
  const fetchConversations = useCallback(async () => {
    const token = session?.access_token;
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/messages/conversations`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setConversations(data.data);
      }
    } catch (err) {
      console.warn('Could not load conversations:', err.message);
    }
  }, [session]);

  useEffect(() => {
    if (!session?.access_token) return;
    fetchConversations();
    const interval = setInterval(fetchConversations, 15000);
    return () => clearInterval(interval);
  }, [session, fetchConversations]);

  const markConversationRead = useCallback(
    async (conversationId) => {
      const token = session?.access_token;
      if (!token || !conversationId) return;

      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
      );

      try {
        await fetch(`${API_URL}/messages/conversations/${conversationId}/read`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch (_) {}
    },
    [session]
  );

  const fetchConversationMessages = useCallback(
    async (conversationId, { silent = false } = {}) => {
      const token = session?.access_token;
      if (!token || !conversationId) return [];
      try {
        if (!silent) setDmLoading(true);
        const res = await fetch(`${API_URL}/messages/conversations/${conversationId}/messages`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          setMessagesByConv((prev) => ({ ...prev, [conversationId]: data.data }));
          return data.data;
        }
        return [];
      } catch (err) {
        console.warn('Error loading conversation messages:', err.message);
        return [];
      } finally {
        if (!silent) setDmLoading(false);
      }
    },
    [session]
  );

  const openOrStartConversation = useCallback(
    async ({ recipientId, rollNumber }) => {
      const token = session?.access_token;
      if (!token) {
        showToast('Please sign in to send messages.', 'error');
        return null;
      }

      try {
        const res = await fetch(`${API_URL}/messages/conversations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ recipientId, rollNumber }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || 'Could not open conversation');
        }

        const conv = data.data;
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === conv.id);
          if (exists) return prev;
          return [conv, ...prev];
        });
        setActiveConversationId(conv.id);
        await fetchConversationMessages(conv.id);
        await markConversationRead(conv.id);
        return conv;
      } catch (err) {
        showToast(err.message || 'Could not open conversation.', 'error');
        return null;
      }
    },
    [session, showToast, fetchConversationMessages, markConversationRead]
  );

  const sendDMMessage = useCallback(
    async (conversationId, { text = '', attachments = [] }) => {
      const token = session?.access_token;
      if (!token || !conversationId) return null;

      try {
        const res = await fetch(`${API_URL}/messages/conversations/${conversationId}/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ content: text, attachments }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || 'Failed to send message');
        }

        const savedMsg = data.data;
        setMessagesByConv((prev) => {
          const existing = prev[conversationId] || [];
          if (existing.some((m) => m.id === savedMsg.id)) return prev;
          return { ...prev, [conversationId]: [...existing, savedMsg] };
        });

        const preview = savedMsg.content
          ? savedMsg.content.slice(0, 120)
          : savedMsg.attachments?.length === 1
          ? '📷 Sent an image'
          : `📷 Sent ${savedMsg.attachments?.length || 0} images`;

        setConversations((prev) => {
          const updated = prev.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  lastMessageAt: savedMsg.createdAt,
                  lastMessagePreview: preview,
                  lastMessageSenderId: savedMsg.senderId,
                  unreadCount: 0,
                }
              : c
          );
          return [...updated].sort(
            (a, b) =>
              new Date(b.lastMessageAt || b.createdAt).getTime() -
              new Date(a.lastMessageAt || a.createdAt).getTime()
          );
        });

        return savedMsg;
      } catch (err) {
        showToast(err.message || 'Message failed to send.', 'error');
        return null;
      }
    },
    [session, showToast]
  );

  // Legacy helper kept for FriendsPage / compatibility
  const startDMWithFriend = useCallback(
    async (friend) => {
      if (!friend) return null;
      return openOrStartConversation({
        recipientId: friend.id,
        rollNumber: friend.rollNumber,
      });
    },
    [openOrStartConversation]
  );

  const totalUnreadDMs = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  // ----------------------------------------------------
  // 5. COMMUNITIES STATE (100% DATABASE-BACKED)
  // ----------------------------------------------------
  const [communitiesList, setCommunitiesList] = useState([]);
  const [discoveryPool, setDiscoveryPool] = useState([]);
  const [joinedCommunities, setJoinedCommunities] = useState([]);
  const [myCommunities, setMyCommunities] = useState([]);
  const [groupChats, setGroupChats] = useState({});
  const [communityMembers, setCommunityMembers] = useState({});
  const [currentGroup, setCurrentGroupState] = useState(() => {
    try {
      return sessionStorage.getItem('campusConnectActiveCommunity') || '';
    } catch {
      return '';
    }
  });
  const [commNotificationCount, setCommNotificationCount] = useState(0);

  const setCurrentGroup = useCallback((groupName) => {
    setCurrentGroupState(groupName || '');
    try {
      if (groupName) {
        sessionStorage.setItem('campusConnectActiveCommunity', groupName);
      } else {
        sessionStorage.removeItem('campusConnectActiveCommunity');
      }
    } catch (_) {}
  }, []);

  const fetchCommunities = useCallback(async () => {
    try {
      const token = session?.access_token;
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${API_URL}/communities`, { headers });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setCommunitiesList(data.data);
        setDiscoveryPool(data.data.map((c) => c.name));
        const joined = data.data.filter((c) => c.isJoined && !c.isOwner).map((c) => c.name);
        const owned = data.data.filter((c) => c.isOwner).map((c) => c.name);
        setJoinedCommunities(joined);
        setMyCommunities(owned);

        setCurrentGroupState((prev) => {
          if (prev && (joined.includes(prev) || owned.includes(prev))) {
            return prev;
          }
          try {
            sessionStorage.removeItem('campusConnectActiveCommunity');
          } catch (_) {}
          return '';
        });
      }
    } catch (err) {
      console.warn('Could not load communities:', err.message);
    }
  }, [session]);

  useEffect(() => {
    fetchCommunities();
  }, [fetchCommunities]);

  const fetchCommunityDetails = useCallback(
    async (groupName, { silent = false } = {}) => {
      const token = session?.access_token;
      if (!token || !groupName) return;
      try {
        const [msgRes, memRes] = await Promise.all([
          fetch(`${API_URL}/communities/${encodeURIComponent(groupName)}/messages`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_URL}/communities/${encodeURIComponent(groupName)}/members`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        const msgData = await msgRes.json();
        const memData = await memRes.json();

        if (msgRes.ok && msgData.success && Array.isArray(msgData.data)) {
          setGroupChats((prev) => ({ ...prev, [groupName]: msgData.data }));
        } else if (!silent && msgData?.message) {
          showToast(msgData.message, 'error');
        }

        if (memRes.ok && memData.success && Array.isArray(memData.data)) {
          setCommunityMembers((prev) => ({ ...prev, [groupName]: memData.data }));
        }
      } catch (err) {
        if (!silent) {
          showToast('Failed to load community messages.', 'error');
        }
      }
    },
    [session, showToast]
  );

  useEffect(() => {
    if (currentGroup && session?.access_token) {
      fetchCommunityDetails(currentGroup);
    }
  }, [currentGroup, session, fetchCommunityDetails]);

  const createNewGroup = async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const token = session?.access_token;
    if (!token) {
      showToast('Please sign in to create a community.', 'error');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/communities`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Could not create community.', 'error');
        return;
      }
      await fetchCommunities();
      setCurrentGroup(trimmed);
      showToast(`Created community "${trimmed}"!`, 'success');
    } catch (_) {
      showToast('Failed to create community.', 'error');
    }
  };

  const joinGroup = async (name) => {
    const token = session?.access_token;
    if (!token) {
      showToast('Please sign in to join a community.', 'error');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/communities/${encodeURIComponent(name)}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Could not join community.', 'error');
        return;
      }
      await fetchCommunities();
      setCurrentGroup(name);
    } catch (_) {
      showToast('Failed to join community.', 'error');
    }
  };

  const leaveGroup = async (name) => {
    const token = session?.access_token;
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/communities/${encodeURIComponent(name)}/leave`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Could not leave community.', 'error');
        return;
      }
      if (currentGroup === name) setCurrentGroup('');
      await fetchCommunities();
    } catch (_) {
      showToast('Failed to leave community.', 'error');
    }
  };

  const deleteGroup = async (name) => {
    if (!window.confirm(`Delete "${name}" permanently? All group chats will be lost.`)) return;
    const token = session?.access_token;
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/communities/${encodeURIComponent(name)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Could not delete community.', 'error');
        return;
      }
      if (currentGroup === name) setCurrentGroup('');
      await fetchCommunities();
      showToast(`Deleted "${name}".`, 'info');
    } catch (_) {
      showToast('Failed to delete community.', 'error');
    }
  };

  const sendGroupMessage = async (groupName, messageText) => {
    const trimmed = (messageText || '').trim();
    if (!trimmed || !groupName) {
      return { ok: false, error: 'Message text is required.' };
    }
    const token = session?.access_token;
    if (!token) {
      const msg = 'Please sign in to send messages.';
      showToast(msg, 'error');
      return { ok: false, error: msg };
    }

    try {
      const res = await fetch(`${API_URL}/communities/${encodeURIComponent(groupName)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ msg: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.data) {
        const errMsg = data.message || 'Failed to send community message.';
        showToast(errMsg, 'error');
        return { ok: false, error: errMsg };
      }

      setGroupChats((prev) => {
        const existing = prev[groupName] || [];
        if (existing.some((m) => m.id && m.id === data.data.id)) return prev;
        return {
          ...prev,
          [groupName]: [...existing, data.data],
        };
      });
      return { ok: true, data: data.data };
    } catch (err) {
      const errMsg = err?.message || 'Network error while sending message.';
      showToast(errMsg, 'error');
      return { ok: false, error: errMsg };
    }
  };

  // ----------------------------------------------------
  // 6. CANTEEN STATE
  // ----------------------------------------------------
  const isUuidItemId = (id) =>
    typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

  const [menu, setMenu] = useState(() => {
    const cached = loadFromStorage('campusConnectMenu', []);
    if (Array.isArray(cached) && cached.length > 0 && cached.every((item) => isUuidItemId(item?.id))) {
      return cached;
    }
    return [];
  });
  const [menuLoading, setMenuLoading] = useState(false);
  const [cart, setCart] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [myOrders, setMyOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const seenNotifIdsRef = useRef(new Set());
  const notifInitializedRef = useRef(false);

  const fetchMenu = useCallback(async () => {
    setMenuLoading(true);
    try {
      const res = await fetch(`${API_URL}/canteen/menu`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setMenu(data.data);
        saveToStorage('campusConnectMenu', data.data);
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message || 'Failed to load canteen menu' };
    } catch (err) {
      console.warn('Could not fetch canteen menu from API:', err.message);
      return { success: false, message: err.message };
    } finally {
      setMenuLoading(false);
    }
  }, []);

  const fetchMyOrders = useCallback(async () => {
    const token = session?.access_token;
    if (!token) {
      setMyOrders([]);
      return { success: false, data: [] };
    }
    setOrdersLoading(true);
    try {
      const res = await fetch(`${API_URL}/canteen/orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setMyOrders(data.data);
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message || 'Failed to load orders' };
    } catch (err) {
      console.warn('Could not fetch canteen orders:', err.message);
      return { success: false, message: err.message };
    } finally {
      setOrdersLoading(false);
    }
  }, [session?.access_token]);

  const fetchNotifications = useCallback(async () => {
    const token = session?.access_token;
    if (!token) {
      setNotifications([]);
      setUnreadNotificationsCount(0);
      seenNotifIdsRef.current = new Set();
      notifInitializedRef.current = false;
      return { success: false, data: [] };
    }
    try {
      const res = await fetch(`${API_URL}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        if (!notifInitializedRef.current) {
          for (const item of data.data) {
            seenNotifIdsRef.current.add(item.id);
          }
          notifInitializedRef.current = true;
        } else {
          let hasNewUpdate = false;
          for (const item of data.data) {
            if (!seenNotifIdsRef.current.has(item.id)) {
              seenNotifIdsRef.current.add(item.id);
              if (!item.isRead) {
                hasNewUpdate = true;
                showToast(
                  item.title,
                  item.type === 'canteen_payment_rejected' ? 'error' : 'success',
                  5500
                );
              }
            }
          }
          if (hasNewUpdate) {
            fetchMyOrders();
          }
        }
        setNotifications(data.data);
        setUnreadNotificationsCount(Number(data.unreadCount || 0));
        return { success: true, data: data.data, unreadCount: data.unreadCount };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  }, [session?.access_token, fetchMyOrders]);

  const markNotificationRead = async (notificationId) => {
    const token = session?.access_token;
    if (!token || !notificationId) return { success: false };

    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId && !n.isRead ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
    );
    setUnreadNotificationsCount((prev) => {
      const target = notifications.find((n) => n.id === notificationId);
      return target && !target.isRead ? Math.max(0, prev - 1) : prev;
    });

    try {
      const res = await fetch(`${API_URL}/notifications/${notificationId}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const markAllNotificationsRead = async () => {
    const token = session?.access_token;
    if (!token) return { success: false };

    const nowIso = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt || nowIso })));
    setUnreadNotificationsCount(0);

    try {
      const res = await fetch(`${API_URL}/notifications/read-all`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  useEffect(() => {
    if (!session?.access_token) {
      setMyOrders([]);
      setNotifications([]);
      setUnreadNotificationsCount(0);
      seenNotifIdsRef.current = new Set();
      notifInitializedRef.current = false;
      return undefined;
    }

    fetchMyOrders();
    fetchNotifications();

    const interval = setInterval(() => {
      fetchNotifications();
      fetchMyOrders();
    }, 10000);

    const handleFocusRefresh = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
        fetchMyOrders();
      }
    };

    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleFocusRefresh);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
    };
  }, [session?.access_token, fetchMyOrders, fetchNotifications]);

  const addToCart = (item, qtyToAdd = 1) => {
    const increment = Math.max(1, Number(qtyToAdd) || 1);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.id === item.id);
      if (idx >= 0) {
        return prev.map((c, i) =>
          i === idx ? { ...c, quantity: Math.min(50, (c.quantity || 1) + increment) } : c
        );
      }
      return [...prev, { ...item, quantity: Math.min(50, increment) }];
    });
  };

  const updateCartItemQuantity = (menuItemId, quantity) => {
    const nextQty = Number(quantity);
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.id !== menuItemId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.id === menuItemId ? { ...item, quantity: Math.min(50, Math.floor(nextQty)) } : item
      )
    );
  };

  const removeFromCart = (idOrIndex) => {
    if (typeof idOrIndex === 'number') {
      setCart((prev) => prev.filter((_, i) => i !== idOrIndex));
    } else {
      setCart((prev) => prev.filter((item) => item.id !== idOrIndex));
    }
  };

  const clearCart = () => setCart([]);

  const placeCanteenOrder = async (idempotencyKey = null) => {
    if (cart.length === 0) {
      showToast('Your cart is empty! Add some items first.', 'error');
      return { success: false, message: 'Cart is empty' };
    }
    const token = session?.access_token;
    if (!token) {
      showToast('Please log in to place a canteen order.', 'error');
      return { success: false, message: 'Authentication required' };
    }

    const requestItems = cart.map((item) => ({
      menuItemId: item.id,
      quantity: Math.max(1, Number(item.quantity) || 1),
    }));

    try {
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };
      if (idempotencyKey) {
        headers['Idempotency-Key'] = idempotencyKey;
      }

      const res = await fetch(`${API_URL}/canteen/order`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: requestItems, idempotencyKey }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setCart([]);
        fetchMyOrders();
        showToast(
          `Order ${data.data.orderCode} created! Complete UPI payment of ₹${Number(data.data.totalAmount).toFixed(2)}.`,
          'success',
          4500
        );
        return { success: true, data: data.data };
      }
      const errMsg = data.message || 'Could not create canteen order.';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    } catch (err) {
      const errMsg = err?.message || 'Network error placing order.';
      showToast(errMsg, 'error');
      return { success: false, message: errMsg };
    }
  };

  const checkout = async (idempotencyKey = null) => placeCanteenOrder(idempotencyKey);

  const fetchCanteenOrderById = useCallback(
    async (orderId) => {
      const token = session?.access_token;
      if (!token) return { success: false, message: 'Authentication required' };
      try {
        const res = await fetch(`${API_URL}/canteen/orders/${orderId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        return await res.json();
      } catch (err) {
        return { success: false, message: err.message };
      }
    },
    [session?.access_token]
  );

  const submitOrderPayment = async (orderId) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Authentication required' };
    try {
      const res = await fetch(`${API_URL}/canteen/orders/${orderId}/payment-submitted`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message, 'success', 5000);
        fetchMyOrders();
      } else {
        showToast(data.message || 'Could not submit payment confirmation.', 'error');
      }
      return data;
    } catch (err) {
      showToast(err.message || 'Network error confirming payment.', 'error');
      return { success: false, message: err.message };
    }
  };

  const cancelCanteenOrder = async (orderId) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Authentication required' };
    try {
      const res = await fetch(`${API_URL}/canteen/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        showToast('Order cancelled.', 'info');
        fetchMyOrders();
      } else {
        showToast(data.message || 'Unable to cancel order.', 'error');
      }
      return data;
    } catch (err) {
      showToast(err.message || 'Network error cancelling order.', 'error');
      return { success: false, message: err.message };
    }
  };

  // ----------------------------------------------------
  // 7. EVENTS & ANNOUNCEMENTS
  // ----------------------------------------------------
  const [events, setEvents] = useState(() => loadFromStorage('campusConnectEvents', sampleEvents));
  const [announcements, setAnnouncements] = useState(() =>
    loadFromStorage('campusConnectAnnouncements', sampleAnnouncements)
  );

  const fetchEvents = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/events`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        setEvents(data.data);
        saveToStorage('campusConnectEvents', data.data);
      }
    } catch (err) {
      console.warn('Could not fetch events:', err.message);
    }
  }, []);

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/announcements`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        setAnnouncements(data.data);
        saveToStorage('campusConnectAnnouncements', data.data);
      }
    } catch (err) {
      console.warn('Could not fetch announcements:', err.message);
    }
  }, []);

  useEffect(() => {
    fetchMenu();
    fetchEvents();
    fetchAnnouncements();
  }, [fetchMenu, fetchEvents, fetchAnnouncements]);

  const toggleEventRegistration = async (eventId) => {
    setEvents((prev) =>
      prev.map((evt) => {
        if (evt.id === eventId) {
          const registered = !evt.registered;
          return {
            ...evt,
            registered,
            attendees: Math.max(0, (evt.attendees || 0) + (registered ? 1 : -1)),
          };
        }
        return evt;
      })
    );

    try {
      await fetch(`${API_URL}/events/${eventId}/rsvp`, { method: 'POST' });
      showToast('Event RSVP updated!', 'success');
    } catch (_) {}
  };

  // ----------------------------------------------------
  // 8. ADMIN CONTROL PANEL ACTIONS
  // ----------------------------------------------------
  const adminGetOverview = async () => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/overview`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminAddCanteenItem = async (itemData) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/canteen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(itemData),
      });
      const data = await res.json();
      if (data.success) {
        await fetchMenu();
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminUpdateCanteenItem = async (id, itemData) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/canteen/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(itemData),
      });
      const data = await res.json();
      if (data.success) {
        await fetchMenu();
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminDeleteCanteenItem = async (id) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/canteen/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        await fetchMenu();
        return { success: true };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminAddEvent = async (eventData) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(eventData),
      });
      const data = await res.json();
      if (data.success) {
        await fetchEvents();
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminUpdateEvent = async (id, eventData) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/events/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(eventData),
      });
      const data = await res.json();
      if (data.success) {
        await fetchEvents();
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminDeleteEvent = async (id) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/events/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        await fetchEvents();
        return { success: true };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminAddAnnouncement = async (annData) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/announcements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(annData),
      });
      const data = await res.json();
      if (data.success) {
        await fetchAnnouncements();
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminUpdateAnnouncement = async (id, annData) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/announcements/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(annData),
      });
      const data = await res.json();
      if (data.success) {
        await fetchAnnouncements();
        return { success: true, data: data.data };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminDeleteAnnouncement = async (id) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/announcements/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        await fetchAnnouncements();
        return { success: true };
      }
      return { success: false, message: data.message };
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminGetOrders = async (status = 'all') => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
      const res = await fetch(`${API_URL}/admin/orders${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminConfirmOrderPayment = async (orderId) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/orders/${orderId}/confirm-payment`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminRejectOrderPayment = async (orderId, reason) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/orders/${orderId}/reject-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ reason }),
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const adminUpdateOrderStatus = async (orderId, status) => {
    const token = session?.access_token;
    if (!token) return { success: false, message: 'Unauthorized' };
    try {
      const res = await fetch(`${API_URL}/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
      });
      return await res.json();
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const pendingRequestsCount = friendRequests.length;
  const savedPosts = posts.filter((p) => p.saved);

  return (
    <AppContext.Provider
      value={{
        API_URL,
        // Theme & Toasts
        theme,
        toggleTheme,
        toasts,
        showToast,
        dismissToast,
        // Auth
        session,
        authLoading,
        login,
        signup,
        logout,
        currentUser,
        updateUserProfile,
        searchStudents,
        // Friends
        friends,
        friendRequests,
        outgoingRequests,
        pendingRequestsCount,
        fetchFriends,
        getFriendshipStatus,
        sendFriendRequest,
        acceptFriendRequest,
        declineFriendRequest,
        removeFriend,
        // Global Feed & Posts
        posts,
        savedPosts,
        postsLoading,
        fetchPosts,
        comments,
        searchQuery,
        setSearchQuery,
        addPost,
        likePost,
        toggleSavePost,
        deletePost,
        fetchComments,
        addComment,
        likeComment,
        toggleReplies,
        // Communities
        communitiesList,
        discoveryPool,
        joinedCommunities,
        myCommunities,
        currentGroup,
        setCurrentGroup,
        groupChats,
        communityMembers,
        commNotificationCount,
        setCommNotificationCount,
        createNewGroup,
        joinGroup,
        leaveGroup,
        deleteGroup,
        sendGroupMessage,
        fetchCommunityDetails,
        // DMs
        conversations,
        activeConversationId,
        setActiveConversationId,
        messagesByConv,
        dmLoading,
        totalUnreadDMs,
        fetchConversations,
        openOrStartConversation,
        fetchConversationMessages,
        sendDMMessage,
        markConversationRead,
        startDMWithFriend,
        // Canteen
        menu,
        menuLoading,
        cart,
        myOrders,
        ordersLoading,
        selectedCategory,
        setSelectedCategory,
        addToCart,
        updateCartItemQuantity,
        removeFromCart,
        clearCart,
        placeCanteenOrder,
        checkout,
        fetchMenu,
        fetchMyOrders,
        fetchCanteenOrderById,
        submitOrderPayment,
        cancelCanteenOrder,
        // Notifications
        notifications,
        unreadNotificationsCount,
        fetchNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        // Events & Announcements
        events,
        fetchEvents,
        toggleEventRegistration,
        announcements,
        fetchAnnouncements,
        // Admin Capabilities
        isAdmin: currentUser?.role === 'admin',
        adminGetOverview,
        adminAddCanteenItem,
        adminUpdateCanteenItem,
        adminDeleteCanteenItem,
        adminGetOrders,
        adminConfirmOrderPayment,
        adminRejectOrderPayment,
        adminUpdateOrderStatus,
        adminAddEvent,
        adminUpdateEvent,
        adminDeleteEvent,
        adminAddAnnouncement,
        adminUpdateAnnouncement,
        adminDeleteAnnouncement,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
