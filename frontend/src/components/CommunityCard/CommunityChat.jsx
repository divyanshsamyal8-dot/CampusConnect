import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import CommunityMembers from './CommunityMembers';
import Avatar from '../Common/Avatar';
import { SendIcon, UsersIcon, TrashIcon, LogOutIcon } from '../Icons/Icons';

export default function CommunityChat({ groupName }) {
  const {
    currentUser,
    myCommunities,
    groupChats,
    leaveGroup,
    deleteGroup,
    sendGroupMessage,
    fetchCommunityDetails,
  } = useApp();

  const [messageInput, setMessageInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [showMembers, setShowMembers] = useState(false);
  const messagesEndRef = useRef(null);

  const isOwner = myCommunities.includes(groupName);
  const messages = groupChats[groupName] || [];

  useEffect(() => {
    setSendError('');
  }, [groupName]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, groupName]);

  useEffect(() => {
    if (!groupName || !fetchCommunityDetails) return;
    const timer = setInterval(() => {
      fetchCommunityDetails(groupName, { silent: true });
    }, 5000);
    return () => clearInterval(timer);
  }, [groupName, fetchCommunityDetails]);

  const handleSend = async () => {
    if (!messageInput.trim() || sending) return;
    setSending(true);
    setSendError('');

    const result = await sendGroupMessage(groupName, messageInput);
    setSending(false);

    if (result?.ok) {
      setMessageInput('');
    } else {
      setSendError(result?.error || 'Could not send message. Please try again.');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="chat-area">
      <div
        style={{
          padding: '16px 20px',
          background: 'var(--card)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              background: 'var(--primary-soft)',
              color: 'var(--primary)',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '18px',
            }}
          >
            #
          </div>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '17px' }}>
              {groupName}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
              Campus community channel
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => setShowMembers((prev) => !prev)}
          >
            <UsersIcon size={14} />
            <span>{showMembers ? 'Hide Members' : 'Members'}</span>
          </button>

          {isOwner && (
            <button
              className="btn btn-danger btn-sm"
              onClick={() => deleteGroup(groupName)}
            >
              <TrashIcon size={14} />
              <span>Delete</span>
            </button>
          )}

          <button
            className="btn btn-secondary btn-sm"
            onClick={() => leaveGroup(groupName)}
          >
            <LogOutIcon size={14} />
            <span>Leave</span>
          </button>
        </div>
      </div>

      <div className="chat-messages">
        {messages.map((m, idx) => {
          const isMe = m.senderId
            ? m.senderId === currentUser.id
            : m.sender === currentUser.name;
          const isSystem = !m.senderId && m.sender === 'System';

          if (isSystem) {
            return (
              <div key={m.id || idx} className="dm-date-divider">
                <span className="dm-date-pill">{m.msg}</span>
              </div>
            );
          }

          return (
            <div
              key={m.id || idx}
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: 8,
                alignSelf: isMe ? 'flex-end' : 'flex-start',
                flexDirection: isMe ? 'row-reverse' : 'row',
                maxWidth: '75%',
              }}
            >
              {!isMe && (
                <Avatar src={m.senderAvatarUrl} name={m.sender} size={28} />
              )}
              <div className={`bubble ${isMe ? 'comm-sent' : 'received'}`} style={{ maxWidth: '100%' }}>
                {!isMe && m.sender && (
                  <div style={{ fontSize: '11.5px', fontWeight: 700, marginBottom: '3px', color: 'var(--primary)' }}>
                    {m.sender}
                  </div>
                )}
                <div>{m.msg}</div>
                <div className="message-time">{m.time}</div>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {showMembers && <CommunityMembers groupName={groupName} />}

      {sendError && (
        <div
          style={{
            padding: '8px 18px',
            background: 'var(--danger-soft)',
            color: 'var(--danger)',
            fontSize: '12.5px',
            borderTop: '1px solid var(--border)',
          }}
        >
          {sendError}
        </div>
      )}

      <div
        style={{
          padding: '14px 18px',
          borderTop: '1px solid var(--border)',
          background: 'var(--card)',
          display: 'flex',
          gap: '10px',
          alignItems: 'center',
        }}
      >
        <input
          type="text"
          value={messageInput}
          onChange={(e) => setMessageInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Message #${groupName}...`}
          disabled={sending}
          style={{ margin: 0, flex: 1 }}
        />
        <button
          className="btn btn-primary"
          onClick={handleSend}
          disabled={sending || !messageInput.trim()}
        >
          <SendIcon size={15} />
          <span>{sending ? 'Sending...' : 'Send'}</span>
        </button>
      </div>
    </div>
  );
}
