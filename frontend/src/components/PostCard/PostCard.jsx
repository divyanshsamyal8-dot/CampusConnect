import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import Avatar from '../Common/Avatar';
import ImageLightbox from '../Common/ImageLightbox';
import CommentList from '../Comment/CommentList';
import {
  ThumbsUpIcon,
  MessageCircleIcon,
  Share2Icon,
  BookmarkIcon,
  UserPlusIcon,
  UserCheckIcon,
  CheckIcon,
  TrashIcon,
} from '../Icons/Icons';
import '../../styles/posts.css';

export default function PostCard({ post }) {
  const {
    currentUser,
    likePost,
    toggleSavePost,
    deletePost,
    getFriendshipStatus,
    sendFriendRequest,
    showToast,
  } = useApp();

  const [commentsExpanded, setCommentsExpanded] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(null);

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/feed#post-${post.id}`;
    if (navigator.share) {
      navigator
        .share({
          title: `Post by ${post.author}`,
          text: (post.text || 'Check out this post on Campus Connect').substring(0, 100),
          url: shareUrl,
        })
        .catch(() => {});
    } else {
      navigator.clipboard.writeText(shareUrl);
      setCopiedToast(true);
      showToast('Post link copied to clipboard!', 'info');
      setTimeout(() => setCopiedToast(false), 2000);
    }
  };

  const friendshipStatus = post.authorRoll
    ? getFriendshipStatus(post.authorRoll, post.authorId)
    : 'none';
  const canAddFriend =
    post.authorRoll &&
    post.authorRoll !== currentUser.rollNumber &&
    !post.isAnon;

  const images = Array.isArray(post.images) ? post.images : [];
  const visibleImages = images.slice(0, 4);
  const gridClass =
    visibleImages.length === 1
      ? 'grid-1'
      : visibleImages.length === 2
      ? 'grid-2'
      : visibleImages.length === 3
      ? 'grid-3'
      : 'grid-4';

  return (
    <article className="card post-card" id={`post-${post.id}`}>
      {/* Header */}
      <div className="post-header">
        <div className="post-author-row">
          <Avatar
            src={post.avatarUrl}
            name={post.author}
            color={post.avatarColor}
            isAnon={post.isAnon}
            size={42}
          />

          <div className="author-meta-col">
            <div className="author-name-row">
              <span className="author-name">{post.author}</span>

              {!post.isAnon && post.authorRoll && (
                <span className="author-roll-badge">{post.authorRoll}</span>
              )}

              {post.tag && <span className="post-tag-pill">{post.tag}</span>}
            </div>

            <div className="post-timestamp">
              {post.date} · {post.time}
            </div>
          </div>
        </div>

        <div className="post-header-actions">
          {canAddFriend && (
            <div>
              {friendshipStatus === 'friends' ? (
                <button className="add-friend-btn friends" disabled>
                  <UserCheckIcon size={13} />
                  <span>Connected</span>
                </button>
              ) : friendshipStatus === 'pending' ? (
                <button className="add-friend-btn pending" disabled>
                  <CheckIcon size={13} />
                  <span>Sent</span>
                </button>
              ) : (
                <button
                  className="add-friend-btn"
                  onClick={() => sendFriendRequest(post.authorRoll, post.author, post.authorId)}
                >
                  <UserPlusIcon size={13} />
                  <span>Add Friend</span>
                </button>
              )}
            </div>
          )}

          {post.isOwnPost && (
            <button
              className="icon-action-btn danger"
              onClick={() => deletePost(post.id)}
              title="Delete this post"
              aria-label="Delete post"
            >
              <TrashIcon size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Body Text */}
      {post.text && <div className="post-content">{post.text}</div>}

      {/* Image Attachments Grid */}
      {visibleImages.length > 0 && (
        <div className={`post-images-grid ${gridClass}`}>
          {visibleImages.map((img, idx) => {
            const extraCount = idx === 3 && images.length > 4 ? images.length - 4 : 0;
            return (
              <div
                key={img.path || img.url || idx}
                className="post-image-cell"
                onClick={() => setLightboxIndex(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setLightboxIndex(idx);
                }}
              >
                <img src={img.url} alt={img.name || `Attachment ${idx + 1}`} loading="lazy" />
                {extraCount > 0 && (
                  <div className="post-image-more-overlay">+{extraCount}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Action Bar */}
      <div className="post-actions">
        <div className="post-actions-left">
          <button
            className={`action-btn ${post.liked ? 'liked' : ''}`}
            onClick={() => likePost(post.id)}
            aria-label="Like post"
          >
            <ThumbsUpIcon size={17} filled={post.liked} />
            <span>{post.likes || 0}</span>
            <span className="action-btn-label">Like</span>
          </button>

          <button
            className={`action-btn ${commentsExpanded ? 'active' : ''}`}
            onClick={() => setCommentsExpanded((prev) => !prev)}
            aria-label="View comments"
          >
            <MessageCircleIcon size={17} />
            <span>{post.comments || 0}</span>
            <span className="action-btn-label">Comment</span>
          </button>

          <button className="action-btn" onClick={handleShare} aria-label="Share post">
            <Share2Icon size={17} />
            <span className="action-btn-label">{copiedToast ? 'Copied!' : 'Share'}</span>
          </button>
        </div>

        <button
          className={`action-btn ${post.saved ? 'saved' : ''}`}
          onClick={() => toggleSavePost(post.id)}
          aria-label={post.saved ? 'Remove from saved posts' : 'Save post'}
          title={post.saved ? 'Saved' : 'Save post'}
        >
          <BookmarkIcon size={17} filled={post.saved} />
          <span className="action-btn-label">{post.saved ? 'Saved' : 'Save'}</span>
        </button>
      </div>

      {/* Expanded Comments */}
      {commentsExpanded && <CommentList postId={post.id} />}

      {/* Lightbox Viewer */}
      <ImageLightbox
        images={lightboxIndex !== null ? images : []}
        currentIndex={lightboxIndex || 0}
        onClose={() => setLightboxIndex(null)}
        onNavigate={(nextIdx) => setLightboxIndex(nextIdx)}
      />
    </article>
  );
}
