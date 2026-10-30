import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import {
  initialPosts,
  initialComments,
  initialFriends,
  initialFriendRequests,
  initialDiscoveryPool,
  initialJoinedGroups,
  initialMyGroups,
  initialGroupChats,
  initialCommunityMembers,
  canteenMenu,
  sampleEvents,
  sampleAnnouncements,
} from '../data/demoData';
import {
  getRandomGradient,
  validateRollNumber,
  formatTime,
  loadFromStorage,
  saveToStorage,
} from '../utils/helpers';

const API_URL = import.meta.env.DEV ? '/api' : (import.meta.env.VITE_API_URL || '/api');

const AppContext = createContext();

export function AppProvider({ children }) {
  // ----------------------------------------------------
  // 1. SUPABASE AUTH & USER SESSION
  // ----------------------------------------------------
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(() =>
    loadFromStorage('campusConnectUser', {
      id: null,
      name: 'Student',
      rollNumber: '',
      email: '',
      avatarColor: getRandomGradient(),
    })
  );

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
          avatarColor: p.avatarUrl || getRandomGradient(),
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
        avatarColor: getRandomGradient(),
        role: meta.role || (user.email === 'campusconnect@mietjammu.in' ? 'admin' : 'student'),
      };
      setCurrentUser(fallback);
      saveToStorage('campusConnectUser', fallback);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      if (currentSession?.user) {
        fetchProfile(currentSession.user, currentSession.access_token);
      }
      setAuthLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(currentSession);
        if (currentSession?.user) {
          fetchProfile(currentSession.user, currentSession.access_token);
        } else {
          setCurrentUser({
            id: null,
            name: 'Student',
            rollNumber: '',
            email: '',
            avatarColor: getRandomGradient(),
          });
        }
        setAuthLoading(false);
      }
    );

    return () => {
      subscription?.unsubscribe();
    };
  }, [fetchProfile]);

  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (!error && data?.session) {
      setSession(data.session);
      const user = data.session.user;
      const meta = user.user_metadata || {};
      const updated = {
        id: user.id,
        name: meta.full_name || meta.name || 'Student',
        rollNumber: meta.roll_number || '',
        email: user.email || '',
        avatarColor: getRandomGradient(),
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

    if (error) {
      return { data: null, error };
    }

    // Detect duplicate email (Supabase returns empty identities array for existing users)
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        data: null,
        error: { message: 'An account with this email address already exists. Please sign in instead.' },
      };
    }

    // Attempt immediate login if session was not returned directly by signup
    if (!data?.session) {
      const loginRes = await supabase.auth.signInWithPassword({ email, password });
      if (!loginRes.error && loginRes.data?.session) {
        setSession(loginRes.data.session);
        const updated = {
          id: loginRes.data.user.id,
          name: fullName,
          rollNumber: rollNumber,
          email: email,
          avatarColor: getRandomGradient(),
        };
        setCurrentUser(updated);
        saveToStorage('campusConnectUser', updated);
        fetchProfile(loginRes.data.user, loginRes.data.session.access_token);
        return { data: loginRes.data, error: null };
      } else if (loginRes.error) {
        return { data: null, error: loginRes.error };
      }
    } else {
      setSession(data.session);
      const updated = {
        id: data.user.id,
        name: fullName,
        rollNumber: rollNumber,
        email: email,
        avatarColor: getRandomGradient(),
      };
      setCurrentUser(updated);
      saveToStorage('campusConnectUser', updated);
      fetchProfile(data.user, data.session.access_token);
    }

    return { data, error: null };
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setCurrentUser({
      id: null,
      name: 'Student',
      rollNumber: '',
      email: '',
      avatarColor: getRandomGradient(),
    });
    localStorage.removeItem('campusConnectUser');
  };

  const updateUserProfile = async (name, rollNumber) => {
    const token = session?.access_token;
    if (token) {
      try {
        await fetch(`${API_URL}/auth/me`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name, rollNumber }),
        });
      } catch (err) {
        console.error('Failed to sync profile update with server:', err);
      }
    }
    setCurrentUser((prev) => {
      const updated = {
        ...prev,
        name: name || prev.name || 'Student',
        rollNumber: rollNumber !== undefined ? rollNumber.toUpperCase() : prev.rollNumber,
      };
      saveToStorage('campusConnectUser', updated);
      return updated;
    });
  };

  // ----------------------------------------------------
  // 2. GLOBAL FEED & POSTS (DATABASE-BACKED)
  // ----------------------------------------------------
  const [posts, setPosts] = useState(() => loadFromStorage('campusConnectPosts', initialPosts));
  const [postsLoading, setPostsLoading] = useState(false);
  const [comments, setComments] = useState(() => loadFromStorage('campusConnectComments', initialComments));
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
        saveToStorage('campusConnectPosts', result.data);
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

  const addPost = async ({ text, tag, isAnon }) => {
    if (!text || !text.trim()) {
      alert('Please enter some text for your post!');
      return false;
    }

    const token = session?.access_token;
    if (!token) {
      alert('Please sign in to publish a post.');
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
          text: text.trim(),
          tag: tag || '',
          isAnon: Boolean(isAnon),
        }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Failed to create post');
      }

      const newPost = result.data;
      setPosts((prev) => [newPost, ...prev]);
      setComments((prev) => ({ ...prev, [newPost.id]: [] }));
      return newPost.id;
    } catch (error) {
      console.error('Error creating post:', error);
      alert(error.message || 'Could not publish your post. Please try again.');
      return false;
    }
  };

  const likePost = async (postId) => {
    const token = session?.access_token;
    if (!token) {
      alert('Please sign in to like posts.');
      return;
    }

    // Optimistic UI update
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          const liked = !p.liked;
          return {
            ...p,
            liked,
            likes: p.likes + (liked ? 1 : -1),
          };
        }
        return p;
      })
    );

    try {
      const res = await fetch(`${API_URL}/posts/${postId}/like`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (data.success && data.data) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, liked: data.data.liked, likes: data.data.likes } : p))
        );
      }
    } catch (err) {
      console.error('Error liking post:', err);
    }
  };

  const deletePost = async (postId) => {
    const token = session?.access_token;
    if (!token) return;

    if (!window.confirm('Are you sure you want to delete this post?')) return;

    try {
      const res = await fetch(`${API_URL}/posts/${postId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (data.success) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
      } else {
        alert(data.message || 'Could not delete post');
      }
    } catch (err) {
      console.error('Error deleting post:', err);
    }
  };

  const fetchComments = async (postId) => {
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
  };

  const addComment = async (postId, parentCommentId, text) => {
    if (!text || !text.trim()) {
      alert('Please enter some text for your comment!');
      return false;
    }

    const token = session?.access_token;
    if (!token) {
      alert('Please sign in to leave a comment.');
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
            const insertReply = (list) => {
              return list.map((c) => {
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
            };
            return { ...prev, [postId]: insertReply(postComments) };
          } else {
            return { ...prev, [postId]: [...postComments, newComment] };
          }
        });

        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, comments: (p.comments || 0) + 1 } : p))
        );

        return newComment.id;
      }
    } catch (err) {
      console.error('Error creating comment:', err);
      alert('Could not submit comment. Please try again.');
      return false;
    }
  };

  const likeComment = async (postId, commentId) => {
    const token = session?.access_token;
    if (!token) return;

    try {
      const res = await fetch(`${API_URL}/posts/comments/${commentId}/like`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json();
      if (data.success && data.data) {
        setComments((prev) => {
          const postComments = prev[postId] ? [...prev[postId]] : [];
          const updateLikes = (list) => {
            return list.map((c) => {
              if (c.id === commentId) {
                return {
                  ...c,
                  liked: data.data.liked,
                  likes: data.data.likes,
                };
              }
              if (c.replies && c.replies.length > 0) {
                return { ...c, replies: updateLikes(c.replies) };
              }
              return c;
            });
          };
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
      const toggle = (list) => {
        return list.map((c) => {
          if (c.id === commentId) {
            return { ...c, showReplies: !c.showReplies };
          }
          if (c.replies && c.replies.length > 0) {
            return { ...c, replies: toggle(c.replies) };
          }
          return c;
        });
      };
      return { ...prev, [postId]: toggle(postComments) };
    });
  };

  // ----------------------------------------------------
  // 3. FRIENDS & REQUESTS STATE
  // ----------------------------------------------------
  const [friends, setFriends] = useState(() => loadFromStorage('campusConnectFriends', initialFriends));
  const [friendRequests, setFriendRequests] = useState(() =>
    loadFromStorage('campusConnectFriendRequests', initialFriendRequests)
  );

  useEffect(() => {
    saveToStorage('campusConnectFriends', friends);
  }, [friends]);

  useEffect(() => {
    saveToStorage('campusConnectFriendRequests', friendRequests);
  }, [friendRequests]);

  const getFriendshipStatus = (rollNumber) => {
    if (!rollNumber) return 'none';
    if (friends.some((f) => f.rollNumber === rollNumber)) return 'friends';
    if (
      friendRequests.some(
        (req) =>
          req.from === currentUser.rollNumber &&
          req.to === rollNumber &&
          req.status === 'pending'
      )
    ) {
      return 'pending';
    }
    if (
      friendRequests.some(
        (req) =>
          req.from === rollNumber &&
          req.to === currentUser.rollNumber &&
          req.status === 'pending'
      )
    ) {
      return 'request_received';
    }
    return 'none';
  };

  const sendFriendRequest = (targetRoll, targetName = '') => {
    const roll = targetRoll.trim().toUpperCase();

    if (!validateRollNumber(roll)) {
      alert('Please enter a valid roll number (Format: NNNNANANNN)');
      return false;
    }

    if (roll === currentUser.rollNumber) {
      alert("You can't send a friend request to yourself!");
      return false;
    }

    if (friends.some((f) => f.rollNumber === roll)) {
      alert('This user is already your friend!');
      return false;
    }

    if (
      friendRequests.some(
        (req) =>
          req.from === currentUser.rollNumber &&
          req.to === roll &&
          req.status === 'pending'
      )
    ) {
      alert('Friend request already sent!');
      return false;
    }

    const newRequest = {
      id: Date.now(),
      from: currentUser.rollNumber || '2025A7R025',
      fromName: currentUser.name || 'Student',
      to: roll,
      toName: targetName || roll,
      status: 'pending',
      timestamp: new Date().toISOString(),
    };

    setFriendRequests((prev) => [newRequest, ...prev]);
    alert(`Friend request sent to ${targetName ? `${targetName} (${roll})` : roll}!`);
    return true;
  };

  const acceptFriendRequest = (requestId) => {
    const request = friendRequests.find((req) => req.id === requestId);
    if (!request) return;

    const newFriend = {
      id: Date.now(),
      name: request.fromName,
      rollNumber: request.from,
      avatarColor: getRandomGradient(),
      timestamp: new Date().toISOString(),
      dmHistory: [
        { text: `You are now connected with ${request.fromName}!`, time: 'Now', sender: 'system' },
      ],
    };

    setFriends((prev) => [newFriend, ...prev]);
    setFriendRequests((prev) =>
      prev.map((req) => (req.id === requestId ? { ...req, status: 'accepted' } : req))
    );
    alert(`You are now friends with ${request.fromName} (${request.from})!`);
  };

  const declineFriendRequest = (requestId) => {
    setFriendRequests((prev) => prev.filter((req) => req.id !== requestId));
  };

  const removeFriend = (friendRoll) => {
    if (window.confirm('Are you sure you want to remove this friend?')) {
      setFriends((prev) => prev.filter((f) => f.rollNumber !== friendRoll));
      setFriendRequests((prev) =>
        prev.filter((req) => !(req.from === friendRoll || req.to === friendRoll))
      );
    }
  };

  // ----------------------------------------------------
  // 4. COMMUNITIES STATE
  // ----------------------------------------------------
  const [discoveryPool] = useState(initialDiscoveryPool);
  const [joinedCommunities, setJoinedCommunities] = useState(initialJoinedGroups);
  const [myCommunities, setMyCommunities] = useState(initialMyGroups);
  const [groupChats, setGroupChats] = useState(initialGroupChats);
  const [communityMembers, setCommunityMembers] = useState(initialCommunityMembers);
  const [currentGroup, setCurrentGroup] = useState('');
  const [commNotificationCount, setCommNotificationCount] = useState(3);

  const createNewGroup = (name) => {
    const trimmed = name.trim();
    if (!trimmed) return;

    if (myCommunities.includes(trimmed) || joinedCommunities.includes(trimmed)) {
      alert('A community with this name already exists in your list!');
      return;
    }

    setMyCommunities((prev) => [trimmed, ...prev]);
    setGroupChats((prev) => ({
      ...prev,
      [trimmed]: [{ msg: `Welcome to ${trimmed}!`, time: 'Now', sender: 'System' }],
    }));
    setCommunityMembers((prev) => ({
      ...prev,
      [trimmed]: [
        {
          name: currentUser.name,
          rollNumber: currentUser.rollNumber || '2025A7R025',
          avatarColor: currentUser.avatarColor,
        },
      ],
    }));
    setCurrentGroup(trimmed);
  };

  const joinGroup = (name) => {
    if (!joinedCommunities.includes(name)) {
      setJoinedCommunities((prev) => [...prev, name]);
      setGroupChats((prev) => ({
        ...prev,
        [name]: prev[name] || [{ msg: `You joined ${name}!`, time: 'Now', sender: 'System' }],
      }));
      setCommunityMembers((prev) => {
        const existing = prev[name] || [];
        if (!existing.some((m) => m.rollNumber === currentUser.rollNumber)) {
          return {
            ...prev,
            [name]: [
              ...existing,
              {
                name: currentUser.name,
                rollNumber: currentUser.rollNumber || '2025A7R025',
                avatarColor: currentUser.avatarColor,
              },
            ],
          };
        }
        return prev;
      });
    }
    setCurrentGroup(name);
    setCommNotificationCount((prev) => Math.max(0, prev - 1));
  };

  const leaveGroup = (name) => {
    setJoinedCommunities((prev) => prev.filter((g) => g !== name));
    setMyCommunities((prev) => prev.filter((g) => g !== name));
    if (currentGroup === name) {
      setCurrentGroup('');
    }
  };

  const deleteGroup = (name) => {
    if (window.confirm(`Delete "${name}" permanently? All group chats will be lost.`)) {
      setMyCommunities((prev) => prev.filter((g) => g !== name));
      if (currentGroup === name) {
        setCurrentGroup('');
      }
    }
  };

  const sendGroupMessage = (groupName, messageText) => {
    if (!messageText.trim() || !groupName) return;

    const time = formatTime();
    setGroupChats((prev) => ({
      ...prev,
      [groupName]: [...(prev[groupName] || []), { msg: messageText.trim(), time, sender: currentUser.name }],
    }));
  };

  // ----------------------------------------------------
  // 5. DIRECT MESSAGING STATE
  // ----------------------------------------------------
  const [activeDMRecipient, setActiveDMRecipient] = useState(null);

  const sendDM = (friendRoll, text) => {
    if (!text.trim() || !friendRoll) return;

    const time = formatTime();
    const sentMsg = { text: text.trim(), time, sender: currentUser.name };

    setFriends((prev) =>
      prev.map((f) => {
        if (f.rollNumber === friendRoll) {
          return {
            ...f,
            dmHistory: [...(f.dmHistory || []), sentMsg],
          };
        }
        return f;
      })
    );
  };

  // ----------------------------------------------------
  // 6. CANTEEN STATE (DATABASE-BACKED)
  // ----------------------------------------------------
  const [menu, setMenu] = useState(() => loadFromStorage('campusConnectMenu', canteenMenu));
  const [cart, setCart] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');

  const fetchMenu = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/canteen/menu`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        setMenu(data.data);
        saveToStorage('campusConnectMenu', data.data);
      }
    } catch (err) {
      console.warn('Could not fetch canteen menu from API, using cached/demo:', err.message);
    }
  }, []);

  const addToCart = (item) => {
    setCart((prev) => [...prev, item]);
  };

  const removeFromCart = (index) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const checkout = () => {
    if (cart.length === 0) {
      alert('Your cart is empty! Add some items first.');
      return false;
    }
    const total = cart.reduce((sum, item) => sum + (item.p || item.price || 0), 0);
    const orderId = 'ORD' + Math.floor(Math.random() * 10000);

    setTimeout(() => {
      alert(
        `Order placed successfully!\nOrder ID: ${orderId}\nTotal: ₹${total}\nEstimated pickup: 15 minutes`
      );
      setCart([]);
    }, 600);
    return true;
  };

  // ----------------------------------------------------
  // 7. EVENTS & ANNOUNCEMENTS (DATABASE-BACKED)
  // ----------------------------------------------------
  const [events, setEvents] = useState(() => loadFromStorage('campusConnectEvents', sampleEvents));
  const [announcements, setAnnouncements] = useState(() => loadFromStorage('campusConnectAnnouncements', sampleAnnouncements));

  const fetchEvents = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/events`);
      const data = await res.json();
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        setEvents(data.data);
        saveToStorage('campusConnectEvents', data.data);
      }
    } catch (err) {
      console.warn('Could not fetch events from API, using cached/demo:', err.message);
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
      console.warn('Could not fetch announcements from API, using cached/demo:', err.message);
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
            attendees: (evt.attendees || 0) + (registered ? 1 : -1),
          };
        }
        return evt;
      })
    );

    try {
      await fetch(`${API_URL}/events/${eventId}/rsvp`, { method: 'POST' });
    } catch (e) {
      // Non-blocking
    }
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

  const pendingRequestsCount = friendRequests.filter(
    (req) => req.to === currentUser.rollNumber && req.status === 'pending'
  ).length;

  return (
    <AppContext.Provider
      value={{
        // Auth
        session,
        authLoading,
        login,
        signup,
        logout,
        currentUser,
        updateUserProfile,
        // Friends
        friends,
        friendRequests,
        pendingRequestsCount,
        getFriendshipStatus,
        sendFriendRequest,
        acceptFriendRequest,
        declineFriendRequest,
        removeFriend,
        // Global Feed & Posts
        posts,
        postsLoading,
        fetchPosts,
        comments,
        searchQuery,
        setSearchQuery,
        addPost,
        likePost,
        deletePost,
        fetchComments,
        addComment,
        likeComment,
        toggleReplies,
        // Communities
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
        // DMs
        activeDMRecipient,
        setActiveDMRecipient,
        sendDM,
        // Canteen
        menu,
        cart,
        selectedCategory,
        setSelectedCategory,
        addToCart,
        removeFromCart,
        checkout,
        fetchMenu,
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
