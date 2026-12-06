import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import CommunitySidebar from '../../components/CommunityCard/CommunitySidebar';
import CommunityChat from '../../components/CommunityCard/CommunityChat';
import { GlobeIcon, PlusIcon } from '../../components/Icons/Icons';
import '../../styles/communities.css';

export default function CommunitiesPage() {
  const { currentGroup, createNewGroup } = useApp();
  const [newGroupName, setNewGroupName] = useState('');

  const handleCreate = () => {
    if (!newGroupName.trim()) return;
    createNewGroup(newGroupName);
    setNewGroupName('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleCreate();
    }
  };

  return (
    <div className="view-section" style={{ maxWidth: 1220, margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div>
          <h1 className="section-header" style={{ marginBottom: 4 }}>
            Communities
          </h1>
          <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Join student clubs, study hubs, and interest channels across campus.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="New community name..."
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            onKeyDown={handleKeyDown}
            style={{ margin: 0, width: '220px' }}
          />
          <button className="btn btn-primary" onClick={handleCreate}>
            <PlusIcon size={16} />
            <span>Create</span>
          </button>
        </div>
      </div>

      <div className="comm-container">
        <CommunitySidebar />

        {currentGroup ? (
          <CommunityChat groupName={currentGroup} />
        ) : (
          <div className="no-group-placeholder">
            <div className="empty-state">
              <div className="empty-state-icon">
                <GlobeIcon size={26} />
              </div>
              <div className="empty-state-title">Select a Community</div>
              <div className="empty-state-desc">
                Choose a group from the left panel or create a new club to start chatting with members.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
