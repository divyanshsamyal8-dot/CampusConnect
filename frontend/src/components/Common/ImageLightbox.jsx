import React, { useEffect } from 'react';
import { XIcon } from '../Icons/Icons';

export default function ImageLightbox({ images = [], currentIndex = 0, onClose, onNavigate }) {
  const isOpen = Array.isArray(images) && images.length > 0;
  const activeImg = isOpen ? images[currentIndex] || images[0] : null;

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowLeft' && images.length > 1) {
        onNavigate?.((currentIndex - 1 + images.length) % images.length);
      }
      if (e.key === 'ArrowRight' && images.length > 1) {
        onNavigate?.((currentIndex + 1) % images.length);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, currentIndex, images.length, onClose, onNavigate]);

  if (!isOpen || !activeImg) return null;

  const src = typeof activeImg === 'string' ? activeImg : activeImg.url || activeImg.signedUrl;
  const caption = typeof activeImg === 'object' ? activeImg.name || activeImg.fileName : '';

  return (
    <div className="lightbox-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <button className="lightbox-close" onClick={onClose} aria-label="Close image preview">
        <XIcon size={20} />
      </button>

      {images.length > 1 && (
        <button
          className="lightbox-nav prev"
          onClick={(e) => {
            e.stopPropagation();
            onNavigate?.((currentIndex - 1 + images.length) % images.length);
          }}
          aria-label="Previous image"
        >
          ‹
        </button>
      )}

      <img
        className="lightbox-img"
        src={src}
        alt={caption || 'Image preview'}
        onClick={(e) => e.stopPropagation()}
      />

      {images.length > 1 && (
        <button
          className="lightbox-nav next"
          onClick={(e) => {
            e.stopPropagation();
            onNavigate?.((currentIndex + 1) % images.length);
          }}
          aria-label="Next image"
        >
          ›
        </button>
      )}

      <div className="lightbox-caption" onClick={(e) => e.stopPropagation()}>
        {images.length > 1 ? `${currentIndex + 1} / ${images.length}` : ''}
        {caption ? ` · ${caption}` : ''}
      </div>
    </div>
  );
}
