import { supabase } from '../lib/supabase';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export function validateImageFile(file, maxSizeMB = 5) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return {
      valid: false,
      error: `Unsupported file type "${file.type || 'unknown'}". Please select a JPG, PNG, WebP, or GIF image.`,
    };
  }
  const maxBytes = maxSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `"${file.name}" exceeds the ${maxSizeMB} MB size limit.`,
    };
  }
  return { valid: true, error: null };
}

function getFileExtension(file) {
  const nameExt = file.name?.split('.').pop()?.toLowerCase();
  if (nameExt && /^[a-z0-9]{2,5}$/.test(nameExt)) return nameExt;
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  if (file.type === 'image/gif') return 'gif';
  return 'jpg';
}

function uniqueId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Upload user profile picture to Supabase Storage ('avatars' bucket)
 * Path format: <userId>/avatar-<timestamp>.<ext>
 */
export async function uploadAvatar(file, userId, onProgress) {
  const check = validateImageFile(file, 5);
  if (!check.valid) throw new Error(check.error);
  if (!userId) throw new Error('You must be signed in to upload a profile picture.');

  onProgress?.(20);
  const ext = getFileExtension(file);
  const path = `${userId}/avatar-${Date.now()}.${ext}`;

  const { error } = await supabase.storage.from('avatars').upload(path, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: true,
  });

  if (error) {
    throw new Error(error.message || 'Failed to upload profile picture to storage.');
  }

  onProgress?.(90);
  const { data: pubData } = supabase.storage.from('avatars').getPublicUrl(path);
  onProgress?.(100);

  return {
    path,
    url: pubData?.publicUrl,
  };
}

/**
 * Remove existing avatar file(s) from Supabase Storage
 */
export async function removeAvatarFromStorage(avatarUrl, userId) {
  if (!avatarUrl || !userId) return;
  try {
    const marker = '/storage/v1/object/public/avatars/';
    const idx = avatarUrl.indexOf(marker);
    if (idx === -1) return;
    const relativePath = decodeURIComponent(avatarUrl.slice(idx + marker.length).split('?')[0]);
    if (relativePath.startsWith(`${userId}/`)) {
      await supabase.storage.from('avatars').remove([relativePath]);
    }
  } catch (err) {
    console.warn('Could not clean up previous avatar:', err.message);
  }
}

/**
 * Upload multiple post images to Supabase Storage ('post-images' bucket)
 * Path format: <userId>/<uuid>.<ext>
 */
export async function uploadPostImages(files, userId, onProgress) {
  if (!userId) throw new Error('Please sign in to upload post images.');
  const list = Array.from(files || []).slice(0, 6);
  if (!list.length) return [];

  for (const file of list) {
    const check = validateImageFile(file, 5);
    if (!check.valid) throw new Error(check.error);
  }

  const uploaded = [];
  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    const ext = getFileExtension(file);
    const path = `${userId}/${uniqueId()}.${ext}`;

    onProgress?.(Math.round(((i + 0.15) / list.length) * 100));

    const { error } = await supabase.storage.from('post-images').upload(path, file, {
      contentType: file.type,
      cacheControl: '3600',
      upsert: false,
    });

    if (error) {
      throw new Error(`Failed to upload "${file.name}": ${error.message}`);
    }

    const { data: pubData } = supabase.storage.from('post-images').getPublicUrl(path);
    uploaded.push({
      path,
      url: pubData?.publicUrl,
      name: file.name,
      mimeType: file.type,
      size: file.size,
    });

    onProgress?.(Math.round(((i + 1) / list.length) * 100));
  }

  return uploaded;
}

/**
 * Upload a private DM image attachment to Supabase Storage ('dm-attachments' private bucket)
 * Path format: <conversationId>/<userId>/<uuid>.<ext>
 */
export async function uploadDmAttachment(file, conversationId, userId, onProgress) {
  const check = validateImageFile(file, 8);
  if (!check.valid) throw new Error(check.error);
  if (!conversationId || !userId) {
    throw new Error('Active conversation and authenticated user are required.');
  }

  onProgress?.(20);
  const ext = getFileExtension(file);
  const storagePath = `${conversationId}/${userId}/${uniqueId()}.${ext}`;

  const { error } = await supabase.storage.from('dm-attachments').upload(storagePath, file, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    throw new Error(error.message || `Failed to upload "${file.name}".`);
  }

  onProgress?.(100);
  return {
    storageBucket: 'dm-attachments',
    storagePath,
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
  };
}

/**
 * Create a signed URL for a private DM attachment via Supabase Storage (enforces participant RLS)
 */
export async function getSignedDmAttachmentUrl(storagePath) {
  if (!storagePath) return null;
  const { data, error } = await supabase.storage
    .from('dm-attachments')
    .createSignedUrl(storagePath, 3600);
  if (error) return null;
  return data?.signedUrl || null;
}
