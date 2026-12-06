import React from 'react';
import { useApp } from '../../context/AppContext';

export default function CommunitySidebar() {
  const {
    discoveryPool,
    joinedCommunities,
    myCommunities,
    currentGroup,
    joinGroup,
    setCurrentGroup,
  } = useApp();

  const availableDiscovery = discoveryPool.filter(
    (g) => !joinedCommunities.includes(g) && !myCommunities.includes(g)
  );

  return (
    <div className="comm-sidebar">
      <div className="comm-section-title">Joined Communities</div>
      <div id="joined-list">
        {joinedCommunities.map((g) => (
          <div
            key={g}
            className={`group-item ${currentGroup === g ? 'active' : ''}`}
            onClick={() => setCurrentGroup(g)}
          >
            <span># {g}</span>
            <span className="tag tag-joined">Joined</span>
          </div>
        ))}
        {joinedCommunities.length === 0 && (
          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', padding: '6px 8px' }}>
            No joined communities yet.
          </div>
        )}
      </div>

      <div className="comm-section-title">My Communities</div>
      <div id="my-comm-list">
        {myCommunities.map((g) => (
          <div
            key={g}
            className={`group-item ${currentGroup === g ? 'active' : ''}`}
            onClick={() => setCurrentGroup(g)}
          >
            <span># {g}</span>
            <span className="tag tag-my">Owner</span>
          </div>
        ))}
        {myCommunities.length === 0 && (
          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', padding: '6px 8px' }}>
            You haven&apos;t created any groups yet.
          </div>
        )}
      </div>

      <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '14px 0' }} />

      <div className="comm-section-title">Discover Campus Groups</div>
      <div id="discovery-list">
        {availableDiscovery.map((g) => (
          <div key={g} className="group-item" onClick={() => joinGroup(g)}>
            <span># {g}</span>
            <button
              className="btn btn-sm btn-secondary"
              onClick={(e) => {
                e.stopPropagation();
                joinGroup(g);
              }}
            >
              Join
            </button>
          </div>
        ))}
        {availableDiscovery.length === 0 && (
          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', padding: '6px 8px' }}>
            {discoveryPool.length === 0
              ? 'No communities created yet. Create one above!'
              : "You've joined all available communities!"}
          </div>
        )}
      </div>
    </div>
  );
}
