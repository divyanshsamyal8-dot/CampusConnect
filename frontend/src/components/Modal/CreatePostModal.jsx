import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { ImageIcon, XIcon } from '../Icons/Icons';
import { validateImageFile, uploadPostImages } from '../../utils/storageUpload';

export default function CreatePostModal({ isOpen, onClose }) {
  const { currentUser, addPost, showToast } = useApp();
  const [tag, setTag] = useState('');
  const [text, setText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const handleSelectFiles = (e) => {
    const incoming = Array.from(e.target.files || []);
    e.target.value = '';
    const next = [...selectedFiles];
    for (const file of incoming) {
      if (next.length >= 6) break;
      const check = validateImageFile(file, 5);
      if (!check.valid) {
        showToast(check.error, 'error');
        continue;
      }
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setSelectedFiles(next);
  };

  const removeFile = (id) => {
    setSelectedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const handleSubmit = async (isAnon) => {
    if (!text.trim() && selectedFiles.length === 0) {
      showToast('Please enter text or attach an image.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let uploadedImages = [];
      if (selectedFiles.length > 0) {
        uploadedImages = await uploadPostImages(
          selectedFiles.map((s) => s.file),
          currentUser.id,
          setUploadProgress
        );
      }

      const postId = await addPost({
        text: text.trim(),
        tag,
        isAnon,
        images: uploadedImages,
      });

      if (postId) {
        selectedFiles.forEach((s) => URL.revokeObjectURL(s.previewUrl));
        setSelectedFiles([]);
        setText('');
        setTag('');
        setUploadProgress(0);
        onClose();
      }
    } catch (err) {
      showToast(err.message || 'Upload failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Create a New Post
          </h2>
          <button
            onClick={onClose}
            className="icon-action-btn"
            aria-label="Close modal"
          >
            <XIcon size={20} />
          </button>
        </div>

        <select
          className="clean-outlined-select"
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          disabled={submitting}
        >
          <option value="">Select a category...</option>
          <option value="📚 Study">📚 Study</option>
          <option value="🎉 Social">🎉 Social</option>
          <option value="⚡ Campus News">⚡ Campus News</option>
          <option value="❓ Question">❓ Question</option>
          <option value="💡 Idea">💡 Idea</option>
          <option value="🏀 Sports">🏀 Sports</option>
          <option value="🎨 Creative">🎨 Creative</option>
          <option value="🔬 Science">🔬 Science</option>
          <option value="💼 Career">💼 Career</option>
          <option value="🎵 Music">🎵 Music</option>
          <option value="🍔 Food">🍔 Food</option>
          <option value="🚗 Transport">🚗 Transport</option>
          <option value="💻 Tech">💻 Tech</option>
          <option value="📅 Events">📅 Events</option>
        </select>

        <textarea
          className="create-textarea"
          placeholder="Share a post, photo, or question..."
          rows={4}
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
                  onClick={() => removeFile(item.id)}
                >
                  <XIcon size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        {submitting && selectedFiles.length > 0 && (
          <div className="upload-progress-bar">
            <div className="upload-progress-fill" style={{ width: `${uploadProgress}%` }} />
          </div>
        )}

        <div className="composer-controls-row" style={{ marginTop: 12 }}>
          <div>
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
              disabled={submitting}
            >
              <ImageIcon size={16} />
              <span>Add Images</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-secondary btn-pill" onClick={() => handleSubmit(true)} disabled={submitting}>
              Post Anonymously
            </button>
            <button className="btn btn-primary btn-pill" onClick={() => handleSubmit(false)} disabled={submitting}>
              {submitting ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
