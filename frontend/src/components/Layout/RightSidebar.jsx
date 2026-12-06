import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import {
  TrendingUpIcon,
  MessageCircleIcon,
  CalendarIcon,
  AnnouncementIcon,
  UtensilsIcon,
  ShieldIcon,
} from '../Icons/Icons';

export default function RightSidebar({ onSelectTag }) {
  const { posts, events, announcements, setSearchQuery } = useApp();
  const navigate = useNavigate();

  // Compute real trending topics from feed posts
  const trendingTopics = useMemo(() => {
    const counts = {};
    for (const post of posts) {
      if (post.tag && post.tag.trim()) {
        counts[post.tag] = (counts[post.tag] || 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [posts]);

  // Compute most active discussions from real posts
  const activeDiscussions = useMemo(() => {
    return [...posts]
      .sort((a, b) => (b.comments || 0) + (b.likes || 0) - ((a.comments || 0) + (a.likes || 0)))
      .slice(0, 3);
  }, [posts]);

  const handleTopicClick = (tag) => {
    if (onSelectTag) {
      onSelectTag(tag);
    } else {
      setSearchQuery(tag);
      navigate('/feed');
    }
  };

  return (
    <aside className="feed-right-panel">
      {/* Trending Topics */}
      <div className="card widget-card">
        <div className="widget-header">
          <TrendingUpIcon size={17} color="var(--primary)" />
          <h3 className="widget-title">Trending Topics</h3>
        </div>
        <div className="widget-list">
          {trendingTopics.length > 0 ? (
            trendingTopics.map(([tag, count]) => (
              <button
                key={tag}
                className="trending-topic-chip"
                onClick={() => handleTopicClick(tag)}
              >
                <span>{tag}</span>
                <span className="trending-count">
                  {count} {count === 1 ? 'post' : 'posts'}
                </span>
              </button>
            ))
          ) : (
            <div className="widget-item-meta">Tag posts with categories to surface trends.</div>
          )}
        </div>
      </div>

      {/* Active Discussions */}
      {activeDiscussions.length > 0 && (
        <div className="card widget-card">
          <div className="widget-header">
            <MessageCircleIcon size={17} color="var(--primary)" />
            <h3 className="widget-title">Active Discussions</h3>
          </div>
          <div className="widget-list">
            {activeDiscussions.map((post) => (
              <a key={post.id} href={`#post-${post.id}`} className="widget-item">
                <div className="widget-item-title">
                  {post.text ? post.text.slice(0, 68) + (post.text.length > 68 ? '…' : '') : 'Photo post'}
                </div>
                <div className="widget-item-meta">
                  {post.author} · {post.comments || 0} comments · {post.likes || 0} likes
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Upcoming Events */}
      <div className="card widget-card">
        <div className="widget-header">
          <CalendarIcon size={17} color="var(--primary)" />
          <h3 className="widget-title">Campus Events</h3>
        </div>
        <div className="widget-list">
          {events && events.length > 0 ? (
            events.slice(0, 3).map((evt) => (
              <Link key={evt.id} to="/events" className="widget-item">
                <div className="widget-item-title">{evt.title}</div>
                <div className="widget-item-meta">
                  {evt.date} · {evt.attendees || 0} attending
                </div>
              </Link>
            ))
          ) : (
            <div className="widget-item-meta">No upcoming events scheduled.</div>
          )}
        </div>
        <Link to="/events" className="widget-more-link">
          Browse all events →
        </Link>
      </div>

      {/* Announcements */}
      <div className="card widget-card">
        <div className="widget-header">
          <AnnouncementIcon size={17} color="var(--primary)" />
          <h3 className="widget-title">Announcements</h3>
        </div>
        <div className="widget-list">
          {announcements && announcements.length > 0 ? (
            announcements.slice(0, 2).map((item) => (
              <Link key={item.id} to="/announcements" className="widget-item">
                <div className="widget-item-title">{item.title}</div>
                <div className="widget-item-meta">
                  {item.date} · {item.priority || 'General'}
                </div>
              </Link>
            ))
          ) : (
            <div className="widget-item-meta">No announcements right now.</div>
          )}
        </div>
        <Link to="/announcements" className="widget-more-link">
          View announcements →
        </Link>
      </div>

      {/* Quick Actions */}
      <div className="card widget-card">
        <div className="widget-header">
          <h3 className="widget-title">Quick Campus Services</h3>
        </div>
        <div className="quick-service-pills">
          <Link to="/canteen" className="quick-pill">
            <UtensilsIcon size={14} />
            <span>Canteen</span>
          </Link>
          <Link to="/support" className="quick-pill">
            <ShieldIcon size={14} />
            <span>Support Desk</span>
          </Link>
        </div>
      </div>
    </aside>
  );
}
