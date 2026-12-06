import React, { useState, useEffect } from 'react';

const PALETTE = ['#EA580C', '#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#D97706'];

function getColorForSeed(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

export default function Avatar({
  src = null,
  name = 'Student',
  color = null,
  size = 40,
  isAnon = false,
  online = false,
  className = '',
  style = {},
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const isHttpSrc = typeof src === 'string' && /^https?:\/\//i.test(src);
  const showImg = !isAnon && isHttpSrc && !imgError;

  const fallbackBg = isAnon
    ? '#78716C'
    : color && !/^https?:\/\//i.test(color)
    ? color
    : getColorForSeed(name || 'S');

  const initial = isAnon ? 'A' : (name ? name.trim().charAt(0).toUpperCase() : 'S');
  const fontSize = Math.max(11, Math.round(size * 0.42));

  const avatarEl = (
    <div
      className={`cc-avatar ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        fontSize: `${fontSize}px`,
        background: showImg ? 'var(--surface-muted)' : fallbackBg,
        ...style,
      }}
    >
      {showImg ? (
        <img
          src={src}
          alt={name || 'Profile avatar'}
          onError={() => setImgError(true)}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );

  if (online) {
    return (
      <div className="cc-avatar-wrapper">
        {avatarEl}
        <span className="cc-online-dot" title="Recently active" />
      </div>
    );
  }

  return avatarEl;
}
