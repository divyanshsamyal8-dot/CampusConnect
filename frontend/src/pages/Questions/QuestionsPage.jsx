import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import PostCard from '../../components/PostCard/PostCard';
import RightSidebar from '../../components/Layout/RightSidebar';
import { HelpCircleIcon } from '../../components/Icons/Icons';

export default function QuestionsPage() {
  const { posts, addPost } = useApp();
  const [questionText, setQuestionText] = useState('');
  const [isAnon, setIsAnon] = useState(false);

  const questionPosts = posts.filter(
    (p) => (p.tag && p.tag.includes('Question')) || (p.text && p.text.includes('?'))
  );

  const handleAskQuestion = async (e) => {
    e.preventDefault();
    if (!questionText.trim()) return;

    const ok = await addPost({
      text: questionText,
      tag: '❓ Question',
      isAnon,
    });

    if (ok) setQuestionText('');
  };

  return (
    <div className="view-section">
      <div className="feed-page-layout">
        <div className="feed-main-column">
          <h1 className="section-header">Questions &amp; Answers</h1>
          <p className="page-subtitle">
            Ask fellow students or faculty about lectures, exams, lost items, or campus life.
          </p>

          <div className="card">
            <h3 style={{ marginTop: 0, marginBottom: '12px', fontSize: 16, color: 'var(--text-primary)' }}>
              Ask the Campus Community
            </h3>
            <form onSubmit={handleAskQuestion}>
              <textarea
                placeholder="What would you like to ask? (e.g., lost items, lecture notes, lab timings)..."
                rows={3}
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', flexWrap: 'wrap', gap: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13.5px', color: 'var(--text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={isAnon}
                    onChange={(e) => setIsAnon(e.target.checked)}
                    style={{ width: 'auto', margin: 0 }}
                  />
                  Ask Anonymously
                </label>
                <button type="submit" className="btn btn-primary btn-pill">
                  <HelpCircleIcon size={16} />
                  <span>Post Question</span>
                </button>
              </div>
            </form>
          </div>

          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '14px' }}>
            Recent Inquiries ({questionPosts.length})
          </h2>

          {questionPosts.length > 0 ? (
            questionPosts.map((post) => <PostCard key={post.id} post={post} />)
          ) : (
            <div className="card empty-state">
              <div className="empty-state-icon">
                <HelpCircleIcon size={24} />
              </div>
              <div className="empty-state-title">No questions yet</div>
              <div className="empty-state-desc">Be the first student to start a Q&amp;A thread!</div>
            </div>
          )}
        </div>

        <RightSidebar />
      </div>
    </div>
  );
}
