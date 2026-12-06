import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { validateRollNumber } from '../../utils/helpers';
import Avatar from '../../components/Common/Avatar';
import {
  SearchIcon,
  UserPlusIcon,
  MessageSquareIcon,
  CheckIcon,
  XIcon,
  UsersIcon,
} from '../../components/Icons/Icons';
import '../../styles/friends.css';

export default function FriendsPage() {
  const navigate = useNavigate();
  const {
    friends,
    friendRequests,
    outgoingRequests,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    removeFriend,
    startDMWithFriend,
    searchStudents,
    getFriendshipStatus,
  } = useApp();

  const [searchInput, setSearchInput] = useState('');
  const [directoryMatches, setDirectoryMatches] = useState([]);
  const [searching, setSearching] = useState(false);

  const upperInput = searchInput.trim().toUpperCase();
  const isRollValid = validateRollNumber(upperInput);

  useEffect(() => {
    if (!searchInput.trim()) {
      setDirectoryMatches([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const t = setTimeout(async () => {
      const results = await searchStudents(searchInput.trim());
      if (!cancelled) {
        setDirectoryMatches(results);
        setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [searchInput, searchStudents]);

  const handleSendByRoll = async () => {
    if (!isRollValid) return;
    const ok = await sendFriendRequest(upperInput);
    if (ok) setSearchInput('');
  };

  const handleMessageFriend = async (friend) => {
    const conv = await startDMWithFriend(friend);
    if (conv) {
      navigate('/messages');
    }
  };

  return (
    <div className="view-section" style={{ maxWidth: 1080, margin: '0 auto' }}>
      <h1 className="section-header">Friends &amp; Connections</h1>
      <p className="page-subtitle">
        Find MIET students by name or roll number, manage requests, and start private conversations.
      </p>

      {/* Search & Add Friends */}
      <div className="card friend-search-card">
        <h3 style={{ marginTop: 0, marginBottom: '14px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <SearchIcon size={18} color="var(--primary)" />
          <span>Find Students by Name or Roll Number</span>
        </h3>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <input
              type="text"
              placeholder="Search name or enter roll number (e.g. 2025A7R025)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              style={{ marginBottom: 0 }}
            />
          </div>
          {isRollValid && (
            <button className="btn btn-primary" onClick={handleSendByRoll}>
              <UserPlusIcon size={16} />
              <span>Send Request to {upperInput}</span>
            </button>
          )}
        </div>

        <div className="roll-format-hint">
          Roll format: <span className="mono">NNNNANANNN</span> (Example: <span className="mono">2025A7R025</span>)
        </div>

        {searchInput.trim() && (
          <div style={{ marginTop: 14 }}>
            {searching ? (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Searching campus directory...</div>
            ) : directoryMatches.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 10 }}>
                {directoryMatches.map((student) => {
                  const status = getFriendshipStatus(student.rollNumber, student.id);
                  return (
                    <div key={student.id} className="friend-item" style={{ marginBottom: 0 }}>
                      <Avatar src={student.avatarUrl} name={student.name} size={40} />
                      <div className="friend-info">
                        <div className="friend-name">{student.name}</div>
                        <div className="friend-roll">{student.rollNumber}</div>
                      </div>
                      {status === 'friends' ? (
                        <button className="friend-action-btn message" onClick={() => handleMessageFriend(student)}>
                          <MessageSquareIcon size={14} />
                          <span>Message</span>
                        </button>
                      ) : status === 'pending' ? (
                        <span className="tag">Sent</span>
                      ) : (
                        <button
                          className="friend-action-btn accept"
                          onClick={() => sendFriendRequest(student.rollNumber, student.name, student.id)}
                        >
                          <UserPlusIcon size={14} />
                          <span>Add</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                No matching registered students found.
              </div>
            )}
          </div>
        )}
      </div>

      <div className="friends-container">
        {/* Pending Requests */}
        <div className="card">
          <h3 style={{ marginTop: 0, marginBottom: '16px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>Incoming Requests</span>
            <span className="badge-pill">{friendRequests.length}</span>
          </h3>

          <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
            {friendRequests.length > 0 ? (
              friendRequests.map((request) => (
                <div key={request.id} className="friend-item">
                  <Avatar src={request.fromAvatarUrl} name={request.fromName} size={42} />
                  <div className="friend-info">
                    <div className="friend-name">{request.fromName}</div>
                    <div className="friend-roll">{request.from}</div>
                    <div className="friend-status status-pending">Pending Request</div>
                  </div>
                  <div className="friend-actions">
                    <button
                      className="friend-action-btn accept"
                      onClick={() => acceptFriendRequest(request.id)}
                    >
                      <CheckIcon size={14} />
                      <span>Accept</span>
                    </button>
                    <button
                      className="friend-action-btn decline"
                      onClick={() => declineFriendRequest(request.id)}
                    >
                      <XIcon size={14} />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state" style={{ padding: '28px 12px' }}>
                <div className="empty-state-title">No pending requests</div>
                <div className="empty-state-desc">Incoming friend requests will appear here.</div>
              </div>
            )}

            {outgoingRequests.length > 0 && (
              <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase' }}>
                  Sent Requests ({outgoingRequests.length})
                </div>
                {outgoingRequests.map((req) => (
                  <div key={req.id} className="friend-item">
                    <Avatar src={req.toAvatarUrl} name={req.toName} size={36} />
                    <div className="friend-info">
                      <div className="friend-name">{req.toName}</div>
                      <div className="friend-roll">{req.to}</div>
                    </div>
                    <button
                      className="friend-action-btn decline"
                      onClick={() => declineFriendRequest(req.id)}
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* My Friends */}
        <div className="card">
          <h3 style={{ marginTop: 0, marginBottom: '16px', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <UsersIcon size={18} color="var(--primary)" />
              <span>My Friends</span>
            </span>
            <span className="tag">{friends.length}</span>
          </h3>

          <div style={{ maxHeight: '420px', overflowY: 'auto' }}>
            {friends.length > 0 ? (
              friends.map((friend) => (
                <div key={friend.id || friend.rollNumber} className="friend-item">
                  <Avatar src={friend.avatarUrl} name={friend.name} size={42} />
                  <div className="friend-info">
                    <div className="friend-name">{friend.name}</div>
                    <div className="friend-roll">{friend.rollNumber}</div>
                    {friend.department && (
                      <div className="friend-status" style={{ color: 'var(--text-secondary)' }}>
                        {friend.department}
                      </div>
                    )}
                  </div>
                  <div className="friend-actions">
                    <button
                      className="friend-action-btn message"
                      onClick={() => handleMessageFriend(friend)}
                    >
                      <MessageSquareIcon size={14} />
                      <span>Message</span>
                    </button>
                    <button
                      className="friend-action-btn remove"
                      onClick={() => removeFriend(friend.id || friend.rollNumber)}
                      title="Remove friend"
                    >
                      <XIcon size={14} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty-state" style={{ padding: '28px 12px' }}>
                <div className="empty-state-title">No friends yet</div>
                <div className="empty-state-desc">
                  Search for classmates above or add friends directly from the Campus Feed.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
