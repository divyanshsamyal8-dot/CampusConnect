import React from 'react';
import { useApp } from '../../context/AppContext';
import Avatar from '../Common/Avatar';
import { UsersIcon } from '../Icons/Icons';

export default function CommunityMembers({ groupName }) {
  const {
    currentUser,
    communityMembers,
    getFriendshipStatus,
    sendFriendRequest,
  } = useApp();

  const members = communityMembers[groupName] || [];

  return (
    <div className="community-members">
      <div className="members-header">
        <UsersIcon size={15} color="var(--primary)" />
        <span>Group Members ({members.length})</span>
      </div>
      <div className="members-grid">
        {members.map((member, idx) => {
          const isMe = member.id === currentUser.id || member.rollNumber === currentUser.rollNumber;
          const friendshipStatus = getFriendshipStatus(member.rollNumber, member.id);
          const isPending = friendshipStatus === 'pending';
          const isFriend = friendshipStatus === 'friends';

          return (
            <div key={member.id || member.rollNumber || idx} className="member-item">
              <Avatar
                src={member.avatarUrl}
                name={member.name}
                color={member.avatarColor}
                size={34}
              />
              <div className="member-info">
                <div className="member-name">
                  {member.name} {isMe && <span style={{ color: 'var(--text-muted)' }}>(You)</span>}
                </div>
                <div className="member-roll">{member.rollNumber}</div>
              </div>
              {!isMe && (
                <button
                  className={`member-action-btn ${isFriend ? 'friends' : ''} ${isPending ? 'pending' : ''}`}
                  onClick={() => sendFriendRequest(member.rollNumber, member.name, member.id)}
                  disabled={isFriend || isPending}
                >
                  {isFriend ? 'Friends ✓' : isPending ? 'Sent' : 'Add'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
