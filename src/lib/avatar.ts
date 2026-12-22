// Profile photos and cover photos live in the public "avatars" bucket at <user id>/<kind>-<timestamp>.jpg;
// profiles.avatar_url / profiles.cover_url hold that path (see migrations 05 and 06).
import { supabase } from './supabase';

const BUCKET = 'avatars';
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

// Stored as JPEGs of these sizes, well under the bucket's 2 MB limit
const KINDS = {
  avatar: { width: 512, height: 512, column: 'avatar_url' },
  cover: { width: 1500, height: 500, column: 'cover_url' },
} as const;
export type PhotoKind = keyof typeof KINDS;

export function avatarUrl(path: string | null | undefined) {
  return path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : undefined;
}

/** Why a chosen file can't be used, or null if it's fine. */
export function photoProblem(file: { type: string; size: number }) {
  if (!file.type.startsWith('image/')) return 'Choose an image file (JPEG, PNG or WebP).';
  if (file.size > MAX_INPUT_BYTES) return 'That photo is too large. Choose one under 15 MB.';
  return null;
}

/** Largest centred crop of a w x h image with the given width/height ratio. */
export function centreCrop(w: number, h: number, ratio: number) {
  const sw = Math.min(w, h * ratio);
  const sh = sw / ratio;
  return { sx: (w - sw) / 2, sy: (h - sh) / 2, sw, sh };
}

async function toJpeg(file: File, width: number, height: number): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This browser can't read that image. Try a JPEG or PNG.");
  }
  const { sx, sy, sw, sh } = centreCrop(bitmap.width, bitmap.height, width / height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not process the photo.'))), 'image/jpeg', 0.86));
}

/** Upload a new photo, point the profile at it, then delete the old file. Returns the new path. */
export async function uploadProfilePhoto(kind: PhotoKind, userId: string, file: File, oldPath?: string | null) {
  const problem = photoProblem(file);
  if (problem) throw new Error(problem);

  const { width, height, column } = KINDS[kind];
  const blob = await toJpeg(file, width, height);
  const path = `${userId}/${kind}-${Date.now()}.jpg`;
  // Short cache: each upload gets a new name anyway, and a removed photo shouldn't linger in the CDN
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '3600' });
  if (upErr) throw upErr;

  const { error: dbErr } = await supabase.from('profiles').update({ [column]: path }).eq('id', userId);
  if (dbErr) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw dbErr;
  }
  if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath]); // best effort; a leftover file is harmless
  return path;
}

export async function removeProfilePhoto(kind: PhotoKind, userId: string, path: string) {
  const { error } = await supabase.from('profiles').update({ [KINDS[kind].column]: null }).eq('id', userId);
  if (error) throw error;
  await supabase.storage.from(BUCKET).remove([path]);
}
