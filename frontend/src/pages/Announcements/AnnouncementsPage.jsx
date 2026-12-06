import React from 'react';
import { useApp } from '../../context/AppContext';
import { AnnouncementIcon, CalendarIcon } from '../../components/Icons/Icons';

export default function AnnouncementsPage() {
  const { announcements } = useApp();

  const getPriorityBadgeStyle = (priority) => {
    if (priority === 'High') {
      return { background: 'var(--danger-soft)', color: 'var(--danger)', borderColor: 'transparent' };
    }
    if (priority === 'Medium') {
      return { background: 'var(--primary-soft)', color: 'var(--primary)', borderColor: 'transparent' };
    }
    return { background: 'var(--success-soft)', color: 'var(--success)', borderColor: 'transparent' };
  };

  return (
    <div className="view-section" style={{ maxWidth: 880, margin: '0 auto' }}>
      <h1 className="section-header">Campus Announcements</h1>
      <p className="page-subtitle">
        Official notices, academic circulars, and important updates from college administration.
      </p>

      {announcements.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {announcements.map((ann) => (
            <div
              key={ann.id}
              className="card"
              style={{ borderLeft: '4px solid var(--primary)', marginBottom: 0 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: 8 }}>
                <span className="tag" style={getPriorityBadgeStyle(ann.priority)}>
                  {ann.priority || 'General'} Priority
                </span>
                <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <CalendarIcon size={13} />
                  <span>{ann.date}</span>
                </span>
              </div>

              <h3 style={{ margin: '4px 0 8px 0', fontSize: '19px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {ann.title}
              </h3>

              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '10px' }}>
                Issued by: <strong style={{ color: 'var(--text-primary)' }}>{ann.sender}</strong>
              </div>

              <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6, fontSize: 14 }}>
                {ann.content}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="card empty-state">
          <div className="empty-state-icon">
            <AnnouncementIcon size={24} />
          </div>
          <div className="empty-state-title">No announcements yet</div>
          <div className="empty-state-desc">Official notices from administration will appear here.</div>
        </div>
      )}
    </div>
  );
}
