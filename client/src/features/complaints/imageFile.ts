/**
 * Photo checks done in the browser before upload, mirroring
 * server/src/middleware/upload.ts. They give instant feedback and save a
 * wasted upload; the server repeats every check.
 */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ACCEPT_ATTRIBUTE = ACCEPTED_TYPES.join(',');

/** Read the first bytes and check the real format, like the server does. */
async function hasImageSignature(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b);
  const isWebp = ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
  return isJpeg || isPng || isWebp;
}

/** Returns an error message, or null if the file is acceptable. */
export async function validateImageFile(file: File): Promise<string | null> {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
    return 'Only JPEG, PNG or WebP images are allowed.';
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'This photo is larger than 5 MB. Choose a smaller one.';
  }
  if (file.size === 0 || !(await hasImageSignature(file))) {
    return "This file doesn't look like a valid JPEG, PNG or WebP image.";
  }
  return null;
}

/**
 * Cloudinary delivery URL with on-the-fly resizing, e.g. a 640px thumbnail.
 * Inserting a transformation segment after /upload/ only changes the URL;
 * Cloudinary generates and caches the variant. Non-Cloudinary URLs are
 * returned unchanged.
 */
export function cloudinaryVariant(url: string, width: number) {
  if (!url.startsWith('https://res.cloudinary.com/') || !url.includes('/image/upload/')) return url;
  return url.replace('/image/upload/', `/image/upload/c_limit,w_${width},f_auto,q_auto/`);
}
