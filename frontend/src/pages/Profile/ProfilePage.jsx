import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { validateRollNumber } from '../../utils/helpers';
import { validateImageFile, uploadAvatar, removeAvatarFromStorage } from '../../utils/storageUpload';
import Avatar from '../../components/Common/Avatar';
import PostCard from '../../components/PostCard/PostCard';
import { CameraIcon, TrashIcon, CheckIcon } from '../../components/Icons/Icons';

export default function ProfilePage() {
  const {
    currentUser,
    updateUserProfile,
    friends,
    joinedCommunities,
    myCommunities,
    posts,
    showToast,
  } = useApp();

  const [name, setName] = useState(currentUser.name || 'Student');
  const [roll, setRoll] = useState(currentUser.rollNumber || '');
  const [department, setDepartment] = useState(currentUser.department || '');
  const [yearOfStudy, setYearOfStudy] = useState(currentUser.yearOfStudy || '');
  const [bio, setBio] = useState(currentUser.bio || '');
  const [isValidRoll, setIsValidRoll] = useState(validateRollNumber(currentUser.rollNumber));

  // Profile picture staging & preview
  const [pendingAvatarFile, setPendingAvatarFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const fileInputRef = useRef(null);

  useEffect(() => {
    setName(currentUser.name || 'Student');
    setRoll(currentUser.rollNumber || '');
    setDepartment(currentUser.department || '');
    setYearOfStudy(currentUser.yearOfStudy || '');
    setBio(currentUser.bio || '');
    setIsValidRoll(validateRollNumber(currentUser.rollNumber));
  }, [currentUser]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleRollChange = (val) => {
    const upper = val.toUpperCase();
    setRoll(upper);
    setIsValidRoll(validateRollNumber(upper));
  };

  const handleSelectAvatar = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const check = validateImageFile(file, 5);
    if (!check.valid) {
      showToast(check.error, 'error');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPendingAvatarFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleCancelAvatarPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPendingAvatarFile(null);
    setPreviewUrl(null);
    setAvatarProgress(0);
  };

  const handleSaveAvatar = async () => {
    if (!pendingAvatarFile || !currentUser.id) return;
    setAvatarBusy(true);
    setAvatarProgress(10);

    try {
      const oldAvatarUrl = currentUser.avatarUrl;
      const { url } = await uploadAvatar(pendingAvatarFile, currentUser.id, setAvatarProgress);
      const res = await updateUserProfile({ avatarUrl: url });
      if (!res.success) {
        throw new Error(res.message || 'Could not save profile picture.');
      }

      if (oldAvatarUrl && oldAvatarUrl !== url) {
        removeAvatarFromStorage(oldAvatarUrl, currentUser.id);
      }

      handleCancelAvatarPreview();
      showToast('Profile picture updated!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to upload profile picture.', 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!currentUser.avatarUrl) return;
    setAvatarBusy(true);
    try {
      const oldUrl = currentUser.avatarUrl;
      const res = await updateUserProfile({ avatarUrl: null });
      if (!res.success) throw new Error(res.message || 'Could not remove picture.');
      await removeAvatarFromStorage(oldUrl, currentUser.id);
      showToast('Profile picture removed.', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to remove profile picture.', 'error');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Full name cannot be empty.', 'error');
      return;
    }
    if (roll && !isValidRoll) {
      showToast('Please enter a valid roll number (Format: NNNNANANNN).', 'error');
      return;
    }

    setSavingProfile(true);
    const res = await updateUserProfile({
      name: name.trim(),
      rollNumber: roll,
      department,
      yearOfStudy,
      bio,
    });
    setSavingProfile(false);

    if (res.success) {
      showToast('Profile details saved!', 'success');
    } else {
      showToast(res.message || 'Failed to save profile.', 'error');
    }
  };

  const myPosts = posts.filter(
    (p) =>
      p.isOwnPost ||
      (!p.isAnon && p.authorRoll && p.authorRoll === currentUser.rollNumber)
  );

  const displayedAvatar = previewUrl || currentUser.avatarUrl;

  return (
    <div className="view-section" style={{ maxWidth: 960, margin: '0 auto' }}>
      <h1 className="section-header">My Profile</h1>
      <p className="page-subtitle">
        Manage your student identity, profile picture, and campus presence.
      </p>

      {/* Profile Header & Avatar Upload Card */}
      <div className="card" style={{ display: 'flex', gap: '28px', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <div style={{ position: 'relative' }}>
            <Avatar
              src={displayedAvatar}
              name={currentUser.name}
              color={currentUser.avatarColor}
              size={108}
              style={{ border: '3px solid var(--border)' }}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              hidden
              onChange={handleSelectAvatar}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarBusy}
              title="Choose profile picture"
              aria-label="Choose profile picture"
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: 'var(--primary)',
                color: '#FFFFFF',
                border: '2px solid var(--card)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <CameraIcon size={16} />
            </button>
          </div>

          {/* Avatar Preview / Action Controls */}
          {pendingAvatarFile ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
              {avatarBusy && (
                <div className="upload-progress-bar" style={{ width: 140, marginBottom: 0 }}>
                  <div className="upload-progress-fill" style={{ width: `${avatarProgress}%` }} />
                </div>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveAvatar}
                  disabled={avatarBusy}
                >
                  <CheckIcon size={14} />
                  <span>{avatarBusy ? 'Saving...' : 'Save Photo'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCancelAvatarPreview}
                  disabled={avatarBusy}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarBusy}
              >
                {currentUser.avatarUrl ? 'Change Photo' : 'Upload Photo'}
              </button>
              {currentUser.avatarUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleRemoveAvatar}
                  disabled={avatarBusy}
                  style={{ color: 'var(--danger)' }}
                >
                  <TrashIcon size={14} />
                  <span>Remove</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div style={{ flex: 1, minWidth: 240 }}>
          <h2 style={{ margin: '0 0 6px 0', fontSize: '24px', color: 'var(--text-primary)' }}>
            {currentUser.name || 'Student'}
          </h2>

          <div
            style={{
              fontSize: '13.5px',
              color: 'var(--text-secondary)',
              marginBottom: '12px',
              display: 'flex',
              gap: '10px',
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <span className="author-roll-badge">{currentUser.rollNumber || 'Roll not set'}</span>
            {currentUser.email && <span className="tag">{currentUser.email}</span>}
            {currentUser.department && <span className="tag tag-orange">{currentUser.department}</span>}
            {currentUser.yearOfStudy && <span className="tag">{currentUser.yearOfStudy}</span>}
          </div>

          {currentUser.bio && (
            <p style={{ margin: '0 0 14px 0', fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {currentUser.bio}
            </p>
          )}

          <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--primary)' }}>
                {friends.length}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Friends</div>
            </div>
            <div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--primary)' }}>
                {joinedCommunities.length + myCommunities.length}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Communities</div>
            </div>
            <div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--primary)' }}>
                {myPosts.length}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Posts Created</div>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Profile Form */}
      <div className="card">
        <h3 style={{ marginTop: 0, marginBottom: '18px', fontSize: '17px', color: 'var(--text-primary)' }}>
          Edit Profile Information
        </h3>

        <form onSubmit={handleSaveProfile}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: 'var(--text-secondary)' }}>
                Full Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name..."
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: 'var(--text-secondary)' }}>
                Institutional Roll Number
              </label>
              <div className={`roll-input-container ${roll ? (isValidRoll ? 'valid' : 'invalid') : ''}`}>
                <input
                  type="text"
                  value={roll}
                  onChange={(e) => handleRollChange(e.target.value)}
                  placeholder="Format: 2025A7R025"
                  maxLength={10}
                />
              </div>
              <div className="roll-format-hint">Format: NNNNANANNN</div>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: 'var(--text-secondary)' }}>
                Department / Branch
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Computer Science & Engineering"
              />
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: 'var(--text-secondary)' }}>
                Year / Semester
              </label>
              <input
                type="text"
                value={yearOfStudy}
                onChange={(e) => setYearOfStudy(e.target.value)}
                placeholder="e.g. 2nd Year"
              />
            </div>
          </div>

          <div style={{ marginTop: 6 }}>
            <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: 'var(--text-secondary)' }}>
              Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell fellow students about your interests, clubs, or skills..."
              maxLength={400}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
            <button type="submit" className="btn btn-primary" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* User's Posts */}
      <div style={{ marginTop: '28px' }}>
        <h2 style={{ fontSize: '19px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '16px' }}>
          My Posts ({myPosts.length})
        </h2>

        {myPosts.length > 0 ? (
          myPosts.map((post) => <PostCard key={post.id} post={post} />)
        ) : (
          <div className="card empty-state">
            <div className="empty-state-title">No public posts yet</div>
            <div className="empty-state-desc">Posts you publish publicly will appear here.</div>
          </div>
        )}
      </div>
    </div>
  );
}
