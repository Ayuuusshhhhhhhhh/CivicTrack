import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';

/**
 * Cloudinary client setup. It's optional: when the credentials are absent,
 * `getCloudinary()` returns null and the image service reports a controlled
 * 503 instead of crashing. The credentials are only passed to the SDK, never
 * logged or returned.
 */
let configured = false;

export function getCloudinary() {
  if (!env.isCloudinaryConfigured) return null;
  if (!configured) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true, // always return https:// URLs
    });
    configured = true;
  }
  return cloudinary;
}

/** Folder for complaint photos, e.g. "civictrack/complaints". */
export const COMPLAINT_IMAGE_FOLDER = `${env.CLOUDINARY_FOLDER}/complaints`;
