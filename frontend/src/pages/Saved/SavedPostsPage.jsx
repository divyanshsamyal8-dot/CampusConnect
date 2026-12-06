import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import PostCard from '../../components/PostCard/PostCard';
import RightSidebar from '../../components/Layout/RightSidebar';
import { BookmarkIcon } from '../../components/Icons/Icons';

export default function SavedPostsPage() {
  const { savedPosts, postsLoading } = useApp();

  return (
    <div className="view-section">
      <div className="feed-page-layout">
        <div className="feed-main-column">
          <h1 className="section-header">Saved Posts</h1>
          <p className="page-subtitle">
            Posts, notes, and campus discussions you bookmarked for quick reference.
          </p>

          {postsLoading ? (
            <div className="card">
              <div className="skeleton" style={{ width: '40%', height: 16, marginBottom: 12 }} />
              <div className="skeleton" style={{ width: '90%', height: 14 }} />
            </div>
          ) : savedPosts.length > 0 ? (
            savedPosts.map((post) => <PostCard key={post.id} post={post} />)
          ) : (
            <div className="card empty-state">
              <div className="empty-state-icon">
                <BookmarkIcon size={24} />
              </div>
              <div className="empty-state-title">No saved posts yet</div>
              <div className="empty-state-desc">
                Tap the Save button on any campus post to bookmark it here.
              </div>
              <Link to="/feed" className="btn btn-primary" style={{ marginTop: 8 }}>
                Explore Campus Feed
              </Link>
            </div>
          )}
        </div>

        <RightSidebar />
      </div>
    </div>
  );
}
