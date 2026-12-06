import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { pool } from '../config/db.js';
import {
  createOrGetConversation,
  getConversations,
  getConversationMessages,
  sendMessageToConversation,
  markConversationRead,
  signConversationAttachment,
} from '../controllers/messageController.js';
import { createPost, getPosts, toggleSavePost } from '../controllers/postController.js';
import { updateMyProfile } from '../controllers/authController.js';
import { sendFriendRequest, acceptFriendRequest } from '../controllers/friendController.js';

const USER_A = {
  id: '11111111-1111-4111-8111-111111111111',
  full_name: 'Aarav Sharma',
  roll_number: '2025A7R001',
  avatar_url: 'https://example.supabase.co/storage/v1/object/public/avatars/u1/a.png',
  role: 'student',
  email: '2025a7r001@mietjammu.in',
  bio: '',
  department: 'CSE',
  year_of_study: '2nd Year',
  last_seen_at: new Date().toISOString(),
  created_at: new Date().toISOString(),
};

const USER_B = {
  id: '22222222-2222-4222-8222-222222222222',
  full_name: 'Bhavya Verma',
  roll_number: '2025A7R002',
  avatar_url: null,
  role: 'student',
  email: '2025a7r002@mietjammu.in',
  bio: '',
  department: 'ECE',
  year_of_study: '2nd Year',
  last_seen_at: new Date().toISOString(),
  created_at: new Date().toISOString(),
};

const USER_C = {
  id: '33333333-3333-4333-8333-333333333333',
  full_name: 'Chirag Mehta',
  roll_number: '2025A7R003',
  avatar_url: null,
  role: 'student',
  email: '2025a7r003@mietjammu.in',
  bio: '',
  department: 'IT',
  year_of_study: '3rd Year',
  last_seen_at: new Date().toISOString(),
  created_at: new Date().toISOString(),
};

// In-memory PostgreSQL mock state
const db = {
  profiles: [USER_A, USER_B, USER_C],
  conversations: [],
  participants: [],
  messages: [],
  attachments: [],
  posts: [],
  postLikes: [],
  savedPosts: [],
  friendships: [],
};

function mockQuery(sql, params = []) {
  const q = sql.replace(/\s+/g, ' ').trim();

  // Profiles lookup by id
  if (q.includes('FROM public.profiles WHERE id = $1')) {
    return { rows: db.profiles.filter((p) => p.id === params[0]) };
  }
  if (q.includes('FROM public.profiles WHERE roll_number = $1')) {
    return { rows: db.profiles.filter((p) => p.roll_number === params[0]) };
  }
  if (q.startsWith('UPDATE public.profiles SET')) {
    const userId = params[params.length - 1];
    const profile = db.profiles.find((p) => p.id === userId);
    if (!profile) return { rows: [] };
    // Detect avatar_url assignment from query string
    const match = q.match(/avatar_url = \$(\d+)/);
    if (match) {
      profile.avatar_url = params[Number(match[1]) - 1];
    }
    return { rows: [{ ...profile }] };
  }

  // Conversations upsert
  if (q.startsWith('INSERT INTO public.conversations')) {
    const pairKey = params[0];
    let conv = db.conversations.find((c) => c.direct_pair_key === pairKey);
    if (!conv) {
      conv = {
        id: crypto.randomUUID(),
        is_direct: true,
        direct_pair_key: pairKey,
        last_message_at: null,
        last_message_preview: '',
        last_message_sender_id: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      db.conversations.push(conv);
    } else {
      conv.updated_at = new Date().toISOString();
    }
    return { rows: [{ ...conv }] };
  }

  if (q.startsWith('INSERT INTO public.conversation_participants')) {
    const [convId, u1, u2] = params;
    for (const uid of [u1, u2]) {
      if (!db.participants.some((p) => p.conversation_id === convId && p.user_id === uid)) {
        db.participants.push({
          id: crypto.randomUUID(),
          conversation_id: convId,
          user_id: uid,
          last_read_at: new Date(0).toISOString(),
          joined_at: new Date().toISOString(),
        });
      }
    }
    return { rows: [] };
  }

  if (q.startsWith('SELECT 1 FROM public.conversation_participants')) {
    const [convId, uid] = params;
    const found = db.participants.some((p) => p.conversation_id === convId && p.user_id === uid);
    return { rows: found ? [{ '?column?': 1 }] : [] };
  }

  if (q.startsWith('SELECT last_read_at FROM public.conversation_participants')) {
    const [convId, myId] = params;
    const other = db.participants.find((p) => p.conversation_id === convId && p.user_id !== myId);
    return { rows: other ? [{ last_read_at: other.last_read_at }] : [] };
  }

  if (q.startsWith('UPDATE public.conversation_participants SET last_read_at = NOW()')) {
    const [convId, uid] = params;
    const part = db.participants.find((p) => p.conversation_id === convId && p.user_id === uid);
    if (!part) return { rows: [] };
    part.last_read_at = new Date().toISOString();
    return { rows: [{ last_read_at: part.last_read_at }] };
  }

  if (q.includes('FROM public.conversations c JOIN public.conversation_participants cp_me')) {
    const myId = params[0];
    const rows = db.participants
      .filter((p) => p.user_id === myId)
      .map((cpMe) => {
        const c = db.conversations.find((cv) => cv.id === cpMe.conversation_id);
        const cpOther = db.participants.find(
          (p) => p.conversation_id === c.id && p.user_id !== myId
        );
        const otherProf = db.profiles.find((pr) => pr.id === cpOther.user_id);
        const unreadCount = db.messages.filter(
          (m) =>
            m.conversation_id === c.id &&
            m.sender_id !== myId &&
            new Date(m.created_at) > new Date(cpMe.last_read_at)
        ).length;
        return {
          id: c.id,
          isDirect: c.is_direct,
          lastMessageAt: c.last_message_at,
          lastMessagePreview: c.last_message_preview,
          lastMessageSenderId: c.last_message_sender_id,
          createdAt: c.created_at,
          updatedAt: c.updated_at,
          myLastReadAt: cpMe.last_read_at,
          otherLastReadAt: cpOther.last_read_at,
          participantId: otherProf.id,
          participantName: otherProf.full_name,
          participantRoll: otherProf.roll_number,
          participantAvatarUrl: otherProf.avatar_url,
          participantDepartment: otherProf.department,
          participantLastSeenAt: otherProf.last_seen_at,
          unreadCount,
        };
      });
    return { rows };
  }

  if (q.includes('FROM public.messages m JOIN public.profiles p ON p.id = m.sender_id')) {
    const convId = params[0];
    const rows = db.messages
      .filter((m) => m.conversation_id === convId)
      .map((m) => {
        const p = db.profiles.find((pr) => pr.id === m.sender_id);
        return {
          ...m,
          sender_name: p.full_name,
          sender_roll: p.roll_number,
          sender_avatar_url: p.avatar_url,
        };
      });
    return { rows };
  }

  if (q.startsWith('INSERT INTO public.messages')) {
    const [convId, senderId, content, attachmentsJson] = params;
    const msg = {
      id: crypto.randomUUID(),
      conversation_id: convId,
      sender_id: senderId,
      content,
      attachments: JSON.parse(attachmentsJson),
      created_at: new Date().toISOString(),
    };
    db.messages.push(msg);
    return { rows: [{ ...msg }] };
  }

  if (q.startsWith('INSERT INTO public.message_attachments')) {
    const [messageId, convId, uploaderId, bucket, path, fileName, mimeType, fileSize] = params;
    db.attachments.push({
      id: crypto.randomUUID(),
      message_id: messageId,
      conversation_id: convId,
      uploader_id: uploaderId,
      storage_bucket: bucket,
      storage_path: path,
      file_name: fileName,
      mime_type: mimeType,
      file_size: fileSize,
    });
    return { rows: [] };
  }

  if (q.startsWith('UPDATE public.conversations SET last_message_at')) {
    const [lastMsgAt, preview, senderId, convId] = params;
    const c = db.conversations.find((cv) => cv.id === convId);
    if (c) {
      c.last_message_at = lastMsgAt;
      c.last_message_preview = preview;
      c.last_message_sender_id = senderId;
    }
    return { rows: [] };
  }

  if (q.startsWith('SELECT 1 FROM public.message_attachments')) {
    const [convId, storagePath] = params;
    const exists = db.attachments.some(
      (a) => a.conversation_id === convId && a.storage_path === storagePath
    );
    return { rows: exists ? [{ '?column?': 1 }] : [] };
  }

  // Posts & Saved Posts
  if (q.startsWith('INSERT INTO public.posts')) {
    const [userId, content, tag, isAnon, imagesJson] = params;
    const post = {
      id: crypto.randomUUID(),
      user_id: userId,
      content,
      tag,
      is_anonymous: isAnon,
      images: JSON.parse(imagesJson),
      likes_count: 0,
      comments_count: 0,
      created_at: new Date().toISOString(),
    };
    db.posts.unshift(post);
    return { rows: [{ ...post }] };
  }

  if (q.includes('FROM public.posts p JOIN public.profiles pr')) {
    const uid = params[0];
    const rows = db.posts.map((p) => {
      const pr = db.profiles.find((u) => u.id === p.user_id);
      const saved = uid ? db.savedPosts.some((s) => s.post_id === p.id && s.user_id === uid) : false;
      return {
        id: p.id,
        text: p.content,
        tag: p.tag,
        images: p.images,
        isAnon: p.is_anonymous,
        likes: p.likes_count,
        comments: p.comments_count,
        created_at: p.created_at,
        authorId: p.is_anonymous ? null : pr.id,
        author: p.is_anonymous ? 'Anonymous Student' : pr.full_name,
        authorRoll: p.is_anonymous ? '' : pr.roll_number,
        authorInitial: p.is_anonymous ? 'A' : pr.full_name.charAt(0).toUpperCase(),
        avatarUrl: p.is_anonymous ? null : pr.avatar_url,
        liked: false,
        saved,
        isOwnPost: uid ? p.user_id === uid : false,
      };
    });
    return { rows };
  }

  if (q.startsWith('SELECT id FROM public.posts WHERE id = $1')) {
    return { rows: db.posts.filter((p) => p.id === params[0]) };
  }

  if (q.startsWith('SELECT id FROM public.saved_posts WHERE post_id = $1 AND user_id = $2')) {
    return {
      rows: db.savedPosts.filter((s) => s.post_id === params[0] && s.user_id === params[1]),
    };
  }

  if (q.startsWith('INSERT INTO public.saved_posts')) {
    db.savedPosts.push({ id: crypto.randomUUID(), post_id: params[0], user_id: params[1] });
    return { rows: [] };
  }

  if (q.startsWith('DELETE FROM public.saved_posts')) {
    db.savedPosts = db.savedPosts.filter(
      (s) => !(s.post_id === params[0] && s.user_id === params[1])
    );
    return { rows: [] };
  }

  // Friendships
  if (q.includes('FROM public.friendships WHERE (requester_id = $1 AND addressee_id = $2)')) {
    const [u1, u2] = params;
    return {
      rows: db.friendships.filter(
        (f) =>
          (f.requester_id === u1 && f.addressee_id === u2) ||
          (f.requester_id === u2 && f.addressee_id === u1)
      ),
    };
  }

  if (q.startsWith('INSERT INTO public.friendships')) {
    const [reqId, addrId] = params;
    const f = {
      id: crypto.randomUUID(),
      requester_id: reqId,
      addressee_id: addrId,
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    db.friendships.push(f);
    return { rows: [f] };
  }

  if (q.startsWith("UPDATE public.friendships SET status = 'accepted'")) {
    const [reqId, userId] = params;
    const f = db.friendships.find(
      (r) => r.id === reqId && r.addressee_id === userId && r.status === 'pending'
    );
    if (!f) return { rows: [] };
    f.status = 'accepted';
    return { rows: [{ id: f.id, requester_id: f.requester_id }] };
  }

  if (q === 'BEGIN' || q === 'COMMIT' || q === 'ROLLBACK') {
    return { rows: [] };
  }

  throw new Error('Unhandled SQL in mock: ' + q);
}

pool.query = async (sql, params) => mockQuery(sql, params);
pool.connect = async () => ({
  query: async (sql, params) => mockQuery(sql, params),
  release: () => {},
});

function createRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

function makeReq(userProfile, { body = {}, params = {}, query = {} } = {}) {
  return {
    user: { id: userProfile.id, email: userProfile.email },
    profile: userProfile,
    accessToken: null,
    body,
    params,
    query,
  };
}

async function runTests() {
  console.log('=== Running Campus Connect Backend Security & Functional Verification ===');

  // 1. Self-conversation rejected
  {
    const res = createRes();
    await createOrGetConversation(makeReq(USER_A, { body: { recipientId: USER_A.id } }), res);
    assert.equal(res.statusCode, 400);
    console.log('✓ 1. Prevented self-conversation');
  }

  // 2. User A starts conversation with User B; User B opens same -> NO duplicate
  let convAB;
  {
    const resA = createRes();
    await createOrGetConversation(makeReq(USER_A, { body: { rollNumber: USER_B.roll_number } }), resA);
    assert.equal(resA.statusCode, 200);
    convAB = resA.body.data.id;

    const resB = createRes();
    await createOrGetConversation(makeReq(USER_B, { body: { recipientId: USER_A.id } }), resB);
    assert.equal(resB.statusCode, 200);
    assert.equal(resB.body.data.id, convAB, 'Must reuse same conversation for A<->B');
    assert.equal(db.conversations.length, 1);
    console.log('✓ 2. Unique 1-to-1 conversation deduplication verified');
  }

  // 3. Sender impersonation attempt ignored (req.body.senderId ignored)
  {
    const res = createRes();
    await sendMessageToConversation(
      makeReq(USER_A, {
        params: { conversationId: convAB },
        body: { content: 'Hey Bhavya! Ready for the coding lab?', senderId: USER_B.id, sender: 'Fake B' },
      }),
      res
    );
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.data.senderId, USER_A.id, 'Sender must ALWAYS come from authenticated session');
    assert.equal(res.body.data.senderName, USER_A.full_name);
    console.log('✓ 3. Sender impersonation blocked (session-derived senderId enforced)');
  }

  // 4. User B sees conversation with unread count, reads message, and replies
  {
    const convListB = createRes();
    await getConversations(makeReq(USER_B), convListB);
    assert.equal(convListB.body.data.length, 1);
    assert.equal(convListB.body.data[0].unreadCount, 1);
    assert.equal(convListB.body.data[0].participant.id, USER_A.id);

    const msgsB = createRes();
    await getConversationMessages(makeReq(USER_B, { params: { conversationId: convAB } }), msgsB);
    assert.equal(msgsB.statusCode, 200);
    assert.equal(msgsB.body.data.length, 1);
    assert.equal(msgsB.body.data[0].senderId, USER_A.id);

    const readRes = createRes();
    await markConversationRead(makeReq(USER_B, { params: { conversationId: convAB } }), readRes);
    assert.equal(readRes.statusCode, 200);

    const replyRes = createRes();
    await sendMessageToConversation(
      makeReq(USER_B, {
        params: { conversationId: convAB },
        body: { content: 'Yes Aarav! Bringing my laptop now.' },
      }),
      replyRes
    );
    assert.equal(replyRes.statusCode, 201);
    assert.equal(replyRes.body.data.senderId, USER_B.id);

    const msgsA = createRes();
    await getConversationMessages(makeReq(USER_A, { params: { conversationId: convAB } }), msgsA);
    assert.equal(msgsA.body.data.length, 2);
    assert.equal(msgsA.body.data[0].senderId, USER_A.id);
    assert.equal(msgsA.body.data[1].senderId, USER_B.id);
    console.log('✓ 4. Bidirectional A<->B messaging, unread counts & read tracking verified');
  }

  // 5. Privacy isolation: User C CANNOT read, write, mark read, or sign attachments in A-B conversation
  {
    const rRead = createRes();
    await getConversationMessages(makeReq(USER_C, { params: { conversationId: convAB } }), rRead);
    assert.equal(rRead.statusCode, 403);

    const rSend = createRes();
    await sendMessageToConversation(
      makeReq(USER_C, { params: { conversationId: convAB }, body: { content: 'Intrusion!' } }),
      rSend
    );
    assert.equal(rSend.statusCode, 403);

    const rMark = createRes();
    await markConversationRead(makeReq(USER_C, { params: { conversationId: convAB } }), rMark);
    assert.equal(rMark.statusCode, 403);

    const rSign = createRes();
    await signConversationAttachment(
      makeReq(USER_C, {
        params: { conversationId: convAB },
        body: { storagePath: `${convAB}/${USER_A.id}/photo.png` },
      }),
      rSign
    );
    assert.equal(rSign.statusCode, 403);

    // User C has 0 conversations in their own list
    const convListC = createRes();
    await getConversations(makeReq(USER_C), convListC);
    assert.equal(convListC.body.data.length, 0);
    console.log('✓ 5. Non-participant (User C) strictly blocked with 403 across all DM endpoints');
  }

  // 6. Private DM attachment ownership validation
  {
    const badPathRes = createRes();
    await sendMessageToConversation(
      makeReq(USER_A, {
        params: { conversationId: convAB },
        body: {
          content: '',
          attachments: [{ storagePath: `other-conv/${USER_B.id}/stolen.png`, fileName: 'stolen.png' }],
        },
      }),
      badPathRes
    );
    assert.equal(badPathRes.statusCode, 403);

    const goodPathRes = createRes();
    await sendMessageToConversation(
      makeReq(USER_A, {
        params: { conversationId: convAB },
        body: {
          content: 'Check this screenshot',
          attachments: [
            {
              storagePath: `${convAB}/${USER_A.id}/diagram.png`,
              fileName: 'diagram.png',
              mimeType: 'image/png',
              fileSize: 20480,
            },
          ],
        },
      }),
      goodPathRes
    );
    assert.equal(goodPathRes.statusCode, 201);
    assert.equal(goodPathRes.body.data.attachments.length, 1);
    assert.equal(db.attachments.length, 1);
    console.log('✓ 6. DM attachment path ownership & relational persistence verified');
  }

  // 7. Post images, anonymous stripping & saved posts
  {
    const imgPostRes = createRes();
    await createPost(
      makeReq(USER_A, {
        body: {
          text: '',
          tag: '💻 Tech',
          isAnon: false,
          images: [
            {
              url: 'https://example.supabase.co/storage/v1/object/public/post-images/u1/1.png',
              path: 'u1/1.png',
              name: '1.png',
            },
          ],
        },
      }),
      imgPostRes
    );
    assert.equal(imgPostRes.statusCode, 201);
    assert.equal(imgPostRes.body.data.images.length, 1);

    const anonPostRes = createRes();
    await createPost(
      makeReq(USER_A, { body: { text: 'Anonymous feedback', tag: '❓ Question', isAnon: true } }),
      anonPostRes
    );
    assert.equal(anonPostRes.statusCode, 201);

    const feedRes = createRes();
    await getPosts(makeReq(USER_B), feedRes);
    const anonInFeed = feedRes.body.data.find((p) => p.isAnon);
    assert.equal(anonInFeed.author, 'Anonymous Student');
    assert.equal(anonInFeed.authorRoll, '');
    assert.equal(anonInFeed.avatarUrl, null);
    assert.equal(anonInFeed.authorId, null);

    // Save & unsave
    const save1 = createRes();
    await toggleSavePost(makeReq(USER_B, { params: { id: imgPostRes.body.data.id } }), save1);
    assert.equal(save1.body.data.saved, true);

    const save2 = createRes();
    await toggleSavePost(makeReq(USER_B, { params: { id: imgPostRes.body.data.id } }), save2);
    assert.equal(save2.body.data.saved, false);
    console.log('✓ 7. Image-only posts, anonymous identity stripping & saved posts verified');
  }

  // 8. Profile picture update, removal & URL validation
  {
    const badProf = createRes();
    await updateMyProfile(makeReq(USER_A, { body: { avatarUrl: 'javascript:alert(1)' } }), badProf);
    assert.equal(badProf.statusCode, 400);

    const updProf = createRes();
    await updateMyProfile(
      makeReq(USER_A, { body: { avatarUrl: 'https://example.supabase.co/storage/v1/object/public/avatars/u1/new.png' } }),
      updProf
    );
    assert.equal(updProf.statusCode, 200);
    assert.ok(updProf.body.data.avatarUrl.endsWith('/new.png'));

    const rmProf = createRes();
    await updateMyProfile(makeReq(USER_A, { body: { avatarUrl: null } }), rmProf);
    assert.equal(rmProf.statusCode, 200);
    assert.equal(rmProf.body.data.avatarUrl, null);
    console.log('✓ 8. Profile picture upload URL validation & removal verified');
  }

  // 9. Friend request authorization
  {
    const reqRes = createRes();
    await sendFriendRequest(makeReq(USER_A, { body: { to: USER_B.roll_number } }), reqRes);
    assert.equal(reqRes.statusCode, 201);
    const friendshipId = reqRes.body.data.id;

    // Requester (A) cannot accept their own outgoing request
    const selfAcc = createRes();
    await acceptFriendRequest(makeReq(USER_A, { body: { requestId: friendshipId } }), selfAcc);
    assert.equal(selfAcc.statusCode, 404);

    // Addressee (B) accepts
    const accB = createRes();
    await acceptFriendRequest(makeReq(USER_B, { body: { requestId: friendshipId } }), accB);
    assert.equal(accB.statusCode, 200);
    console.log('✓ 9. Friend request addressee-only acceptance verified');
  }

  console.log('\nALL 9 BACKEND SECURITY & FUNCTIONAL TEST SUITES PASSED!');
  process.exit(0);
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
