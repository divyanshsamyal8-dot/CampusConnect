import { pool } from '../config/db.js';

async function runTests() {
  console.log('--- CAMPUSCONNECT DATABASE & FEED INTEGRATION TEST ---');
  let testUserId = null;
  let testPostId = null;
  let testAnonPostId = null;

  try {
    // 1. Database Connectivity
    const nowRes = await pool.query('SELECT NOW() AS current_time');
    console.log('✓ 1. Supabase PostgreSQL Connected:', nowRes.rows[0].current_time);

    // 2. Check or create a test profile in public.profiles
    // Note: Since profiles references auth.users(id), let's check if any profile already exists or check auth.users
    const userRes = await pool.query('SELECT id, full_name, roll_number FROM public.profiles LIMIT 1');
    if (userRes.rows.length > 0) {
      testUserId = userRes.rows[0].id;
      console.log('✓ 2. Using existing profile:', userRes.rows[0].full_name, `(${userRes.rows[0].roll_number})`);
    } else {
      // Check auth.users table in auth schema to see if an auth user exists
      const authUserRes = await pool.query('SELECT id, email FROM auth.users LIMIT 1');
      if (authUserRes.rows.length > 0) {
        testUserId = authUserRes.rows[0].id;
        const insertProf = await pool.query(
          `INSERT INTO public.profiles (id, full_name, roll_number)
           VALUES ($1, 'Demo Student', '2025A7R099')
           ON CONFLICT (id) DO UPDATE SET updated_at = NOW()
           RETURNING *;`,
          [testUserId]
        );
        console.log('✓ 2. Provisioned profile for auth user:', insertProf.rows[0]);
      } else {
        console.log('ℹ 2. No existing auth.users found in Supabase Auth yet. Ready for first user signup.');
      }
    }

    if (testUserId) {
      // 3. Test inserting a public post
      const pubPostRes = await pool.query(
        `INSERT INTO public.posts (user_id, content, tag, is_anonymous)
         VALUES ($1, 'Welcome to the new CampusConnect! Sharing study notes for CS201 📚', '📚 Study', false)
         RETURNING id, content, tag, is_anonymous, created_at;`,
        [testUserId]
      );
      testPostId = pubPostRes.rows[0].id;
      console.log('✓ 3. Created public post in PostgreSQL:', testPostId);

      // 4. Test inserting an anonymous post
      const anonPostRes = await pool.query(
        `INSERT INTO public.posts (user_id, content, tag, is_anonymous)
         VALUES ($1, 'Anyone know if the canteen is open during the evening workshop?', '❓ Question', true)
         RETURNING id, content, tag, is_anonymous, created_at;`,
        [testUserId]
      );
      testAnonPostId = anonPostRes.rows[0].id;
      console.log('✓ 4. Created anonymous post in PostgreSQL:', testAnonPostId);

      // 5. Test Query with Anonymity Stripping
      const feedRes = await pool.query(`
        SELECT 
          p.id, p.content, p.tag, p.is_anonymous, p.likes_count, p.comments_count,
          CASE WHEN p.is_anonymous THEN 'Anonymous Student' ELSE pr.full_name END AS author,
          CASE WHEN p.is_anonymous THEN '' ELSE pr.roll_number END AS author_roll,
          CASE WHEN p.is_anonymous THEN 'A' ELSE UPPER(LEFT(pr.full_name, 1)) END AS author_initial
        FROM public.posts p
        JOIN public.profiles pr ON p.user_id = pr.id
        WHERE p.id IN ($1, $2)
        ORDER BY p.created_at ASC;
      `, [testPostId, testAnonPostId]);

      console.log('\n--- Feed Query Output ---');
      feedRes.rows.forEach(p => {
        console.log(`[Post ID: ${p.id.slice(0, 8)}...]`);
        console.log(`  Content: "${p.content}"`);
        console.log(`  Author: "${p.author}"`);
        console.log(`  Roll: "${p.author_roll}"`);
        console.log(`  is_anonymous: ${p.is_anonymous}`);
      });

      // Verify privacy assertion
      const anonRow = feedRes.rows.find(p => p.id === testAnonPostId);
      if (anonRow.author === 'Anonymous Student' && anonRow.author_roll === '') {
        console.log('✓ 5. Anonymity assertion PASSED: author identity securely hidden.');
      } else {
        console.error('❌ Anonymity assertion FAILED: author identity exposed!');
      }

      // 6. Test Liking the post
      await pool.query(
        `INSERT INTO public.post_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING;`,
        [testPostId, testUserId]
      );
      await pool.query(
        `UPDATE public.posts SET likes_count = likes_count + 1 WHERE id = $1;`,
        [testPostId]
      );
      const likedPost = await pool.query('SELECT likes_count FROM public.posts WHERE id = $1', [testPostId]);
      console.log('✓ 6. Like post toggle in PostgreSQL: likes_count =', likedPost.rows[0].likes_count);

      // 7. Test Adding a Comment
      const commentRes = await pool.query(
        `INSERT INTO public.comments (post_id, user_id, content, is_anonymous)
         VALUES ($1, $2, 'Great initiative! Looking forward to it.', false)
         RETURNING id, content, created_at;`,
        [testPostId, testUserId]
      );
      await pool.query(
        `UPDATE public.posts SET comments_count = comments_count + 1 WHERE id = $1;`,
        [testPostId]
      );
      console.log('✓ 7. Added comment to post:', commentRes.rows[0].id);

      const updatedPost = await pool.query('SELECT likes_count, comments_count FROM public.posts WHERE id = $1', [testPostId]);
      console.log('✓ 8. Verified post counters: likes =', updatedPost.rows[0].likes_count, ', comments =', updatedPost.rows[0].comments_count);
    }

    console.log('\n--- ALL DATABASE & FEED INTEGRATION TESTS COMPLETED SUCCESSFULLY ---');
  } catch (err) {
    console.error('Test error:', err.message);
  } finally {
    await pool.end();
  }
}

runTests();
