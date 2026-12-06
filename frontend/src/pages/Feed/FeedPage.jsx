import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import PostComposer from '../../components/PostCard/PostComposer';
import PostCard from '../../components/PostCard/PostCard';
import RightSidebar from '../../components/Layout/RightSidebar';
import '../../styles/posts.css';

const FILTER_CATEGORIES = [
  { label: 'All', value: '' },
  { label: '📚 Study', value: '📚 Study' },
  { label: '💻 Tech', value: '💻 Tech' },
  { label: '❓ Question', value: '❓ Question' },
  { label: '⚡ Campus News', value: '⚡ Campus News' },
  { label: '🎉 Social', value: '🎉 Social' },
  { label: '🏀 Sports', value: '🏀 Sports' },
  { label: '💼 Career', value: '💼 Career' },
];

export default function FeedPage() {
  const { posts, postsLoading, searchQuery, setSearchQuery } = useApp();
  const [selectedTag, setSelectedTag] = useState('');
  const [sortBy, setSortBy] = useState('latest');

  const visiblePosts = useMemo(() => {
    let list = [...posts];
    if (selectedTag) {
      list = list.filter((p) => p.tag === selectedTag);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          (p.text && p.text.toLowerCase().includes(q)) ||
          (p.tag && p.tag.toLowerCase().includes(q)) ||
          (p.author && p.author.toLowerCase().includes(q)) ||
          (p.authorRoll && p.authorRoll.toLowerCase().includes(q))
      );
    }

    if (sortBy === 'likes') {
      list.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    } else if (sortBy === 'discussed') {
      list.sort((a, b) => (b.comments || 0) - (a.comments || 0));
    }
    return list;
  }, [posts, selectedTag, searchQuery, sortBy]);

  return (
    <div className="view-section">
      <div className="feed-page-layout">
        <div className="feed-main-column">
          <h1 className="section-header">Campus Feed</h1>
          <p className="page-subtitle">
            Explore student posts, campus updates, study resources, and photo moments.
          </p>

          <PostComposer defaultTag={selectedTag} />

          {/* Filter & Sort Controls */}
          <div className="feed-filter-bar">
            <div className="feed-category-chips">
              {FILTER_CATEGORIES.map((cat) => (
                <button
                  key={cat.label}
                  className={`filter-chip ${selectedTag === cat.value ? 'active' : ''}`}
                  onClick={() => setSelectedTag(cat.value)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <select
              className="feed-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort posts"
            >
              <option value="latest">Latest</option>
              <option value="likes">Most Liked</option>
              <option value="discussed">Most Discussed</option>
            </select>
          </div>

          {searchQuery && (
            <div className="search-filter-banner">
              <span>
                Searching for <strong>&quot;{searchQuery}&quot;</strong> ({visiblePosts.length})
              </span>
              <button className="clear-filter-btn" onClick={() => setSearchQuery('')}>
                Clear
              </button>
            </div>
          )}

          {postsLoading ? (
            [1, 2].map((i) => (
              <div key={i} className="card">
                <div className="skeleton" style={{ width: '45%', height: 16, marginBottom: 12 }} />
                <div className="skeleton" style={{ width: '100%', height: 14, marginBottom: 8 }} />
                <div className="skeleton" style={{ width: '70%', height: 14 }} />
              </div>
            ))
          ) : visiblePosts.length > 0 ? (
            visiblePosts.map((post) => <PostCard key={post.id} post={post} />)
          ) : (
            <div className="card empty-state">
              <div className="empty-state-title">No matching posts</div>
              <div className="empty-state-desc">
                Try clearing your category filter or publish the first post in this topic.
              </div>
            </div>
          )}
        </div>

        <RightSidebar onSelectTag={(tag) => setSelectedTag(tag)} />
      </div>
    </div>
  );
}
