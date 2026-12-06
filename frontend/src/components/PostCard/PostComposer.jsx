import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import Avatar from '../Common/Avatar';
import { ImageIcon, XIcon } from '../Icons/Icons';
import { validateImageFile, uploadPostImages } from '../../utils/storageUpload';

const POST_TAGS = [
  '📚 Study',
  '🎉 Social',
  '⚡ Campus News',
  '❓ Question',
  '💡 Idea',
  '🏀 Sports',
  '🎨 Creative',
  '🔬 Science',
  '💼 Career',
  '🎵 Music',
  '🍔 Food',
  '🚗 Transport',
  '💻 Tech',
  '📅 Events',
];

export default function PostComposer({ defaultTag = '' }) {
  const { currentUser, addPost, showToast } = useApp();
  const [text, setText] = useState('');
  const [tag, setTag] = useState(defaultTag);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef(null);

  const handleSelectFiles = (e) => {
    const incoming = Array.from(e.target.files || []);
    e.target.value = '';
    if (!incoming.length) return;

    setUploadError('');
    const next = [...selectedFiles];

    for (const file of incoming) {
      if (next.length >= 6) {
        showToast('Maximum 6 images per post.', 'info');
        break;
      }
      const check = validateImageFile(file, 5);
      if (!check.valid) {
        setUploadError(check.error);
        showToast(check.error, 'error');
        continue;
      }
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    setSelectedFiles(next);
  };

  const handleRemoveFile = (id) => {
    setSelectedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handlePublish = async (isAnon) => {
    if (!text.trim() && selectedFiles.length === 0) {
      showToast('Write something or attach at least one image.', 'error');
      return;
    }

    setSubmitting(true);
    setUploadError('');
    setUploadProgress(0);

    try {
      let uploadedImages = [];
      if (selectedFiles.length > 0) {
        uploadedImages = await uploadPostImages(
          selectedFiles.map((s) => s.file),
          currentUser.id,
          (pct) => setUploadProgress(pct)
        );
      }

      const createdId = await addPost({
        text: text.trim(),
        tag,
        isAnon,
        images: uploadedImages,
      });

      if (createdId) {
        selectedFiles.forEach((s) => URL.revokeObjectURL(s.previewUrl));
        setSelectedFiles([]);
        setText('');
        setTag(defaultTag);
        setUploadProgress(0);
      }
    } catch (err) {
      setUploadError(err.message || 'Image upload failed. Please try again.');
      showToast(err.message || 'Image upload failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="card post-create-card">
      <div className="create-card-header">
        <Avatar
          src={currentUser.avatarUrl}
          name={currentUser.name}
          color={currentUser.avatarColor}
          size={42}
        />
        <div className="create-header-text">
          <span className="create-title">Share with campus</span>
          <span className="create-subtitle">
            Posting as <strong>{currentUser.name || 'Student'}</strong>
            {currentUser.rollNumber ? ` · ${currentUser.rollNumber}` : ''}
          </span>
        </div>
      </div>

      <textarea
        className="create-textarea"
        placeholder="What's happening on campus? Share notes, events, photos, or ask a question..."
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={submitting}
      />

      {selectedFiles.length > 0 && (
        <div className="composer-image-previews">
          {selectedFiles.map((item) => (
            <div key={item.id} className="composer-preview-tile">
              <img src={item.previewUrl} alt={item.file.name} />
              <button
                type="button"
                className="composer-remove-img"
                onClick={() => handleRemoveFile(item.id)}
                aria-label={`Remove ${item.file.name}`}
                disabled={submitting}
              >
                <XIcon size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      {submitting && selectedFiles.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
            Uploading images... {uploadProgress}%
          </div>
          <div className="upload-progress-bar">
            <div className="upload-progress-fill" style={{ width: `${uploadProgress}%` }} />
          </div>
        </div>
      )}

      {uploadError && (
        <div
          style={{
            marginBottom: 12,
            padding: '8px 12px',
            borderRadius: '10px',
            background: 'var(--danger-soft)',
            color: 'var(--danger)',
            fontSize: 12.5,
          }}
        >
          {uploadError}
        </div>
      )}

      <div className="composer-controls-row">
        <div className="composer-tools">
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
            className="composer-tool-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={submitting || selectedFiles.length >= 6}
          >
            <ImageIcon size={16} />
            <span>Photo{selectedFiles.length > 0 ? ` (${selectedFiles.length}/6)` : ''}</span>
          </button>

          <select
            className="composer-tag-select"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            disabled={submitting}
            aria-label="Select post category"
          >
            <option value="">Add topic tag...</option>
            {POST_TAGS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div className="composer-actions">
          <button
            type="button"
            className="btn btn-secondary btn-pill"
            onClick={() => handlePublish(true)}
            disabled={submitting}
          >
            Post Anonymously
          </button>
          <button
            type="button"
            className="btn btn-primary btn-pill"
            onClick={() => handlePublish(false)}
            disabled={submitting}
          >
            {submitting ? 'Publishing...' : 'Publish Post'}
          </button>
        </div>
      </div>
    </div>
  );
}
