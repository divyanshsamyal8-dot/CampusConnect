import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import Avatar from '../../components/Common/Avatar';
import ImageLightbox from '../../components/Common/ImageLightbox';
import {
  SearchIcon,
  PlusIcon,
  ImageIcon,
  SmileIcon,
  SendIcon,
  XIcon,
  CheckIcon,
  CheckCheckIcon,
  ArrowLeftIcon,
  MessageSquareIcon,
  RefreshCwIcon,
} from '../../components/Icons/Icons';
import {
  validateImageFile,
  uploadDmAttachment,
  getSignedDmAttachmentUrl,
} from '../../utils/storageUpload';
import '../../styles/chat.css';

const QUICK_EMOJIS = [
  '😀', '😂', '🥹', '😍', '🔥', '👍',
  '👏', '🙌', '🎉', '❤️', '🙏', '💯',
  '📚', '💻', '☕', '🚀', '✨', '😅',
];

function getDateLabel(isoDate) {
  const d = new Date(isoDate);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function formatMessageTime(isoDate) {
  if (!isoDate) return '';
  return new Date(isoDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatShortConvTime(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function isRecentlyActive(lastSeenAt) {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() < 5 * 60 * 1000;
}

function DmAttachmentImage({ attachment, onOpenLightbox }) {
  const [url, setUrl] = useState(attachment.signedUrl || null);
  const [loading, setLoading] = useState(!attachment.signedUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (attachment.signedUrl) {
      setUrl(attachment.signedUrl);
      setLoading(false);
      return;
    }
    if (attachment.storagePath) {
      setLoading(true);
      getSignedDmAttachmentUrl(attachment.storagePath)
        .then((signed) => {
          if (!mounted) return;
          if (signed) {
            setUrl(signed);
            setFailed(false);
          } else {
            setFailed(true);
          }
        })
        .catch(() => {
          if (mounted) setFailed(true);
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
    }
    return () => {
      mounted = false;
    };
  }, [attachment.signedUrl, attachment.storagePath]);

  if (loading) {
    return <div className="dm-attachment-loading">Loading image...</div>;
  }

  if (failed || !url) {
    return (
      <div className="dm-attachment-loading" style={{ color: 'var(--danger)' }}>
        Image unavailable
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={attachment.fileName || 'Shared attachment'}
      className="dm-attachment-img"
      onClick={() => onOpenLightbox(url, attachment.fileName)}
      loading="lazy"
    />
  );
}

export default function ChatPage() {
  const {
    currentUser,
    friends,
    conversations,
    activeConversationId,
    setActiveConversationId,
    messagesByConv,
    dmLoading,
    fetchConversations,
    openOrStartConversation,
    fetchConversationMessages,
    sendDMMessage,
    markConversationRead,
    searchStudents,
    showToast,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [showStudentFinder, setShowStudentFinder] = useState(false);
  const [directoryResults, setDirectoryResults] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);

  const [composerText, setComposerText] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [sending, setSending] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [lightboxData, setLightboxData] = useState({ images: [], index: 0 });

  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeMessages = activeConversationId ? messagesByConv[activeConversationId] || [] : [];

  // Load messages when active conversation changes & poll every 4s for live replies
  useEffect(() => {
    if (!activeConversationId) return;
    fetchConversationMessages(activeConversationId);
    markConversationRead(activeConversationId);

    const timer = setInterval(() => {
      fetchConversationMessages(activeConversationId, { silent: true });
      markConversationRead(activeConversationId);
    }, 4000);

    return () => clearInterval(timer);
  }, [activeConversationId, fetchConversationMessages, markConversationRead]);

  // Auto-scroll to bottom when message count changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, activeConversationId]);

  // Search campus student directory when finder is open or searchTerm has text
  useEffect(() => {
    if (!showStudentFinder && !searchTerm.trim()) {
      setDirectoryResults([]);
      return;
    }

    let cancelled = false;
    setDirectoryLoading(true);
    const timeout = setTimeout(async () => {
      const users = await searchStudents(searchTerm.trim());
      if (!cancelled) {
        setDirectoryResults(users);
        setDirectoryLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [searchTerm, showStudentFinder, searchStudents]);

  const filteredConversations = useMemo(() => {
    if (!searchTerm.trim()) return conversations;
    const q = searchTerm.toLowerCase().trim();
    return conversations.filter(
      (c) =>
        c.participant?.name?.toLowerCase().includes(q) ||
        c.participant?.rollNumber?.toLowerCase().includes(q) ||
        c.lastMessagePreview?.toLowerCase().includes(q)
    );
  }, [conversations, searchTerm]);

  // Also allow starting chat directly from friends who don't have a conversation yet
  const friendsWithoutConv = useMemo(() => {
    const convUserIds = new Set(conversations.map((c) => c.participant?.id));
    return friends.filter((f) => !convUserIds.has(f.id));
  }, [friends, conversations]);

  const handleSelectConversation = (conv) => {
    setActiveConversationId(conv.id);
    setShowStudentFinder(false);
  };

  const handleStartWithUser = async (user) => {
    const conv = await openOrStartConversation({
      recipientId: user.id,
      rollNumber: user.rollNumber,
    });
    if (conv) {
      setShowStudentFinder(false);
      setSearchTerm('');
      await fetchConversations();
    }
  };

  const handleSelectFiles = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;

    setUploadError(null);
    const next = [...pendingFiles];
    for (const file of files) {
      if (next.length >= 4) {
        showToast('Maximum 4 images per message.', 'info');
        break;
      }
      const check = validateImageFile(file, 8);
      if (!check.valid) {
        showToast(check.error, 'error');
        continue;
      }
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        uploadedMeta: null,
      });
    }
    setPendingFiles(next);
  };

  const removePendingFile = (id) => {
    setPendingFiles((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleSend = async () => {
    if (!activeConversationId || sending) return;
    const trimmed = composerText.trim();
    if (!trimmed && pendingFiles.length === 0) return;

    setSending(true);
    setUploadError(null);
    setUploadProgress(0);

    try {
      const uploadedAttachments = [];
      const total = pendingFiles.length;

      for (let i = 0; i < total; i++) {
        const item = pendingFiles[i];
        if (item.uploadedMeta) {
          uploadedAttachments.push(item.uploadedMeta);
          continue;
        }
        const meta = await uploadDmAttachment(
          item.file,
          activeConversationId,
          currentUser.id,
          (pct) => {
            const overall = Math.round(((i + pct / 100) / total) * 100);
            setUploadProgress(overall);
          }
        );
        item.uploadedMeta = meta;
        uploadedAttachments.push(meta);
      }

      const sent = await sendDMMessage(activeConversationId, {
        text: trimmed,
        attachments: uploadedAttachments,
      });

      if (sent) {
        pendingFiles.forEach((p) => URL.revokeObjectURL(p.previewUrl));
        setPendingFiles([]);
        setComposerText('');
        setShowEmojiPicker(false);
        setUploadProgress(0);
      }
    } catch (err) {
      setUploadError(err.message || 'Image upload failed. Click Send to retry.');
      showToast(err.message || 'Failed to upload image attachment.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleComposerKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Group messages with date dividers & consecutive sender grouping
  const renderedItems = useMemo(() => {
    const items = [];
    let lastDateStr = '';

    for (let i = 0; i < activeMessages.length; i++) {
      const msg = activeMessages[i];
      const prev = i > 0 ? activeMessages[i - 1] : null;
      const msgDateStr = new Date(msg.createdAt).toDateString();

      if (msgDateStr !== lastDateStr) {
        items.push({ type: 'date', key: `date-${msgDateStr}-${i}`, label: getDateLabel(msg.createdAt) });
        lastDateStr = msgDateStr;
      }

      const prevSameDate = prev && new Date(prev.createdAt).toDateString() === msgDateStr;
      const within3Min =
        prev && Math.abs(new Date(msg.createdAt) - new Date(prev.createdAt)) < 3 * 60 * 1000;
      const isGroupStart = !prevSameDate || prev.senderId !== msg.senderId || !within3Min;

      const next = i < activeMessages.length - 1 ? activeMessages[i + 1] : null;
      const nextSameDate = next && new Date(next.createdAt).toDateString() === msgDateStr;
      const nextWithin3Min =
        next && Math.abs(new Date(next.createdAt) - new Date(msg.createdAt)) < 3 * 60 * 1000;
      const isGroupEnd = !nextSameDate || next.senderId !== msg.senderId || !nextWithin3Min;

      items.push({
        type: 'msg',
        key: msg.id,
        msg,
        isGroupStart,
        isGroupEnd,
      });
    }

    return items;
  }, [activeMessages]);

  return (
    <div className="view-section" style={{ paddingBottom: 16 }}>
      <div className={`dm-shell ${activeConversation ? 'has-active' : ''}`}>
        {/* LEFT: Conversation List & Student Finder */}
        <aside className="dm-sidebar">
          <div className="dm-sidebar-header">
            <div className="dm-sidebar-top">
              <h1 className="dm-sidebar-title">Messages</h1>
              <button
                type="button"
                className="dm-new-chat-btn"
                onClick={() => setShowStudentFinder((prev) => !prev)}
              >
                <PlusIcon size={14} />
                <span>{showStudentFinder ? 'Conversations' : 'New Chat'}</span>
              </button>
            </div>

            <div className="dm-search-box">
              <SearchIcon size={15} color="var(--text-muted)" />
              <input
                type="text"
                placeholder={
                  showStudentFinder
                    ? 'Search students by name or roll...'
                    : 'Search conversations or students...'
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setSearchTerm('')}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="dm-conv-list">
            {showStudentFinder ? (
              <>
                <div className="dm-section-caption">Start a New Conversation</div>
                {directoryLoading ? (
                  <div style={{ padding: 14, fontSize: 13, color: 'var(--text-secondary)' }}>
                    Searching students...
                  </div>
                ) : directoryResults.length > 0 ? (
                  directoryResults.map((student) => (
                    <button
                      key={student.id}
                      type="button"
                      className="dm-conv-item"
                      onClick={() => handleStartWithUser(student)}
                    >
                      <Avatar
                        src={student.avatarUrl}
                        name={student.name}
                        size={40}
                        online={isRecentlyActive(student.lastSeenAt)}
                      />
                      <div className="dm-conv-body">
                        <div className="dm-conv-top">
                          <span className="dm-conv-name">{student.name}</span>
                        </div>
                        <div className="dm-conv-bottom">
                          <span className="dm-conv-preview mono">{student.rollNumber}</span>
                        </div>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="empty-state" style={{ padding: '24px 12px' }}>
                    <div className="empty-state-desc">No matching students found.</div>
                  </div>
                )}
              </>
            ) : (
              <>
                {filteredConversations.length > 0 ? (
                  filteredConversations.map((conv) => {
                    const isActive = conv.id === activeConversationId;
                    const hasUnread = (conv.unreadCount || 0) > 0;
                    const isMine = conv.lastMessageSenderId === currentUser.id;
                    return (
                      <button
                        key={conv.id}
                        type="button"
                        className={`dm-conv-item ${isActive ? 'active' : ''} ${hasUnread ? 'unread' : ''}`}
                        onClick={() => handleSelectConversation(conv)}
                      >
                        <Avatar
                          src={conv.participant?.avatarUrl}
                          name={conv.participant?.name}
                          size={44}
                          online={isRecentlyActive(conv.participant?.lastSeenAt)}
                        />
                        <div className="dm-conv-body">
                          <div className="dm-conv-top">
                            <span className="dm-conv-name">{conv.participant?.name || 'Student'}</span>
                            <span className="dm-conv-time">
                              {formatShortConvTime(conv.lastMessageAt || conv.createdAt)}
                            </span>
                          </div>
                          <div className="dm-conv-bottom">
                            <span className="dm-conv-preview">
                              {conv.lastMessagePreview
                                ? `${isMine ? 'You: ' : ''}${conv.lastMessagePreview}`
                                : conv.participant?.rollNumber || 'Start a conversation'}
                            </span>
                            {hasUnread && (
                              <span className="dm-unread-badge">{conv.unreadCount}</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                ) : (
                  !searchTerm &&
                  friendsWithoutConv.length === 0 && (
                    <div className="empty-state" style={{ padding: '36px 16px' }}>
                      <div className="empty-state-icon">
                        <MessageSquareIcon size={22} />
                      </div>
                      <div className="empty-state-title">No conversations yet</div>
                      <div className="empty-state-desc">
                        Click "New Chat" above to find a student by name or roll number and start messaging.
                      </div>
                    </div>
                  )
                )}

                {/* Quick access to Friends without an open conversation yet */}
                {friendsWithoutConv.length > 0 && !searchTerm && (
                  <>
                    <div className="dm-section-caption">Friends</div>
                    {friendsWithoutConv.map((friend) => (
                      <button
                        key={friend.id}
                        type="button"
                        className="dm-conv-item"
                        onClick={() => handleStartWithUser(friend)}
                      >
                        <Avatar
                          src={friend.avatarUrl}
                          name={friend.name}
                          size={40}
                          online={isRecentlyActive(friend.lastSeenAt)}
                        />
                        <div className="dm-conv-body">
                          <div className="dm-conv-top">
                            <span className="dm-conv-name">{friend.name}</span>
                          </div>
                          <div className="dm-conv-bottom">
                            <span className="dm-conv-preview">Say hello · {friend.rollNumber}</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </>
                )}

                {/* Directory matches when typing in search */}
                {searchTerm.trim() && directoryResults.length > 0 && (
                  <>
                    <div className="dm-section-caption">Campus Directory</div>
                    {directoryResults.map((student) => (
                      <button
                        key={student.id}
                        type="button"
                        className="dm-conv-item"
                        onClick={() => handleStartWithUser(student)}
                      >
                        <Avatar src={student.avatarUrl} name={student.name} size={40} />
                        <div className="dm-conv-body">
                          <div className="dm-conv-top">
                            <span className="dm-conv-name">{student.name}</span>
                          </div>
                          <div className="dm-conv-bottom">
                            <span className="dm-conv-preview mono">{student.rollNumber}</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </>
                )}
              </>
            )}
          </div>
        </aside>

        {/* RIGHT: Active Conversation Window */}
        <section className="dm-thread">
          {activeConversation ? (
            <>
              <div className="dm-thread-header">
                <div className="dm-thread-contact">
                  <button
                    type="button"
                    className="dm-back-mobile"
                    onClick={() => setActiveConversationId(null)}
                    aria-label="Back to conversations"
                  >
                    <ArrowLeftIcon size={16} />
                  </button>
                  <Avatar
                    src={activeConversation.participant?.avatarUrl}
                    name={activeConversation.participant?.name}
                    size={40}
                    online={isRecentlyActive(activeConversation.participant?.lastSeenAt)}
                  />
                  <div>
                    <div className="dm-contact-name">
                      {activeConversation.participant?.name || 'Student'}
                    </div>
                    <div className="dm-contact-meta">
                      <span className="mono">{activeConversation.participant?.rollNumber}</span>
                      {activeConversation.participant?.department && (
                        <span>· {activeConversation.participant.department}</span>
                      )}
                      {isRecentlyActive(activeConversation.participant?.lastSeenAt) && (
                        <span style={{ color: 'var(--success)', fontWeight: 600 }}>· Active now</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="dm-messages-scroll">
                {dmLoading && activeMessages.length === 0 ? (
                  <div style={{ margin: 'auto', color: 'var(--text-secondary)', fontSize: 13.5 }}>
                    Loading conversation history...
                  </div>
                ) : renderedItems.length > 0 ? (
                  renderedItems.map((item) => {
                    if (item.type === 'date') {
                      return (
                        <div key={item.key} className="dm-date-divider">
                          <span className="dm-date-pill">{item.label}</span>
                        </div>
                      );
                    }

                    const { msg, isGroupStart, isGroupEnd } = item;
                    const isOutgoing = msg.senderId === currentUser.id;
                    const hasImages = Array.isArray(msg.attachments) && msg.attachments.length > 0;
                    const imagesOnly = hasImages && !msg.content;

                    return (
                      <div
                        key={item.key}
                        className={`dm-msg-row ${isOutgoing ? 'outgoing' : 'incoming'} ${
                          isGroupStart ? 'group-start' : ''
                        }`}
                      >
                        <div className="dm-msg-avatar-slot">
                          {!isOutgoing && isGroupEnd && (
                            <Avatar
                              src={msg.senderAvatarUrl || activeConversation.participant?.avatarUrl}
                              name={msg.senderName}
                              size={28}
                            />
                          )}
                        </div>

                        <div className="dm-msg-content-col">
                          {!isOutgoing && isGroupStart && (
                            <div className="dm-sender-label">{msg.senderName}</div>
                          )}

                          <div className={`dm-bubble ${imagesOnly ? 'has-images-only' : ''}`}>
                            {hasImages && (
                              <div className="dm-attachments-grid">
                                {msg.attachments.map((att, idx) => (
                                  <DmAttachmentImage
                                    key={att.storagePath || idx}
                                    attachment={att}
                                    onOpenLightbox={(url, fileName) =>
                                      setLightboxData({
                                        images: [{ url, name: fileName }],
                                        index: 0,
                                      })
                                    }
                                  />
                                ))}
                              </div>
                            )}
                            {msg.content && <div>{msg.content}</div>}
                          </div>

                          {isGroupEnd && (
                            <div className="dm-msg-meta" title={new Date(msg.createdAt).toLocaleString()}>
                              <span>{formatMessageTime(msg.createdAt)}</span>
                              {isOutgoing && (
                                <span
                                  className="dm-read-receipt"
                                  title={msg.isRead ? 'Read' : 'Sent'}
                                >
                                  {msg.isRead ? <CheckCheckIcon size={13} /> : <CheckIcon size={13} color="var(--text-muted)" />}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="empty-state" style={{ margin: 'auto' }}>
                    <div className="empty-state-icon">
                      <MessageSquareIcon size={24} />
                    </div>
                    <div className="empty-state-title">
                      Say hello to {activeConversation.participant?.name}
                    </div>
                    <div className="empty-state-desc">
                      Your messages and shared photos are private to this conversation.
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <div className="dm-composer">
                {pendingFiles.length > 0 && (
                  <div className="dm-pending-images">
                    {pendingFiles.map((item) => (
                      <div key={item.id} className="dm-pending-thumb">
                        <img src={item.previewUrl} alt={item.file.name} />
                        <button
                          type="button"
                          className="dm-pending-remove"
                          onClick={() => removePendingFile(item.id)}
                          aria-label="Remove image"
                          disabled={sending}
                        >
                          <XIcon size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {sending && pendingFiles.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      Uploading private attachment... {uploadProgress}%
                    </div>
                    <div className="upload-progress-bar" style={{ marginBottom: 0 }}>
                      <div className="upload-progress-fill" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  </div>
                )}

                {uploadError && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderRadius: 10,
                      background: 'var(--danger-soft)',
                      color: 'var(--danger)',
                      fontSize: 12.5,
                    }}
                  >
                    <span>{uploadError}</span>
                    <button type="button" className="btn btn-sm btn-danger" onClick={handleSend}>
                      <RefreshCwIcon size={13} />
                      <span>Retry</span>
                    </button>
                  </div>
                )}

                <div className="dm-composer-row">
                  {showEmojiPicker && (
                    <div className="dm-emoji-popover">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          className="dm-emoji-btn"
                          onClick={() => setComposerText((prev) => prev + em)}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="dm-composer-actions">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      hidden
                      onChange={handleSelectFiles}
                    />
                    <button
                      type="button"
                      className="icon-action-btn"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={sending}
                      title="Attach image"
                      aria-label="Attach image"
                    >
                      <ImageIcon size={19} />
                    </button>
                    <button
                      type="button"
                      className="icon-action-btn"
                      onClick={() => setShowEmojiPicker((prev) => !prev)}
                      disabled={sending}
                      title="Insert emoji"
                      aria-label="Insert emoji"
                    >
                      <SmileIcon size={19} />
                    </button>
                  </div>

                  <textarea
                    className="dm-composer-textarea"
                    placeholder={`Message ${activeConversation.participant?.name || ''}... (Enter to send, Shift+Enter for new line)`}
                    rows={1}
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    disabled={sending}
                  />

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSend}
                    disabled={sending || (!composerText.trim() && pendingFiles.length === 0)}
                    aria-label="Send message"
                  >
                    <SendIcon size={16} />
                    <span>{sending ? 'Sending...' : 'Send'}</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-state" style={{ margin: 'auto' }}>
              <div className="empty-state-icon">
                <MessageSquareIcon size={26} />
              </div>
              <div className="empty-state-title">Select a conversation</div>
              <div className="empty-state-desc">
                Choose a conversation from the left sidebar or start a new private chat with any MIET student.
              </div>
              <button
                type="button"
                className="btn btn-primary"
                style={{ marginTop: 8 }}
                onClick={() => setShowStudentFinder(true)}
              >
                <PlusIcon size={16} />
                <span>Find a Student</span>
              </button>
            </div>
          )}
        </section>
      </div>

      <ImageLightbox
        images={lightboxData.images}
        currentIndex={lightboxData.index}
        onClose={() => setLightboxData({ images: [], index: 0 })}
        onNavigate={(idx) => setLightboxData((prev) => ({ ...prev, index: idx }))}
      />
    </div>
  );
}
