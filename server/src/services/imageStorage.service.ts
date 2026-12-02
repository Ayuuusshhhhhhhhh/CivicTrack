import { randomBytes } from 'node:crypto';
import type { UploadApiResponse } from 'cloudinary';
import { COMPLAINT_IMAGE_FOLDER, getCloudinary } from '../config/cloudinary.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Image storage behind a small interface (upload / delete), so the rest of
 * the app doesn't depend on Cloudinary's SDK and a different provider could
 * be swapped in later.
 */

export interface StoredImage {
  url: string;
  publicId: string;
}

const UPLOAD_TIMEOUT_MS = 30_000;

/** Log Cloudinary failures without anything that could identify credentials. */
function describeCloudinaryError(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const e = err as { http_code?: number; message?: string; error?: { message?: string } };
    const code = e.http_code ?? '';
    const message = e.message ?? e.error?.message ?? 'unknown error';
    return `${code} ${message}`.trim();
  }
  return String(err);
}

export function isImageStorageEnabled(): boolean {
  return getCloudinary() !== null;
}

/**
 * Upload an image buffer. `name` becomes the last part of the public ID
 * (we pass the complaint ID, so files are easy to find in the dashboard).
 *
 * Errors: 503 IMAGE_UPLOAD_UNAVAILABLE if not configured, 502
 * IMAGE_UPLOAD_FAILED if Cloudinary rejects or times out. The client never
 * sees Cloudinary's raw error.
 */
/**
 * Random part of every new public ID: 12 bytes (96 bits) as 16 URL-safe
 * characters. Complaint IDs are sequential, so without it anyone who knows
 * the cloud name (visible in every image URL) could guess the URL of every
 * complaint photo.
 *
 * This only makes URLs unguessable. It is NOT access control: anyone who
 * has a URL can open the image, and URLs can be shared or leaked.
 */
export function randomImageSuffix(): string {
  return randomBytes(12).toString('base64url');
}

export async function uploadImage(buffer: Buffer, name: string): Promise<StoredImage> {
  const cloudinary = getCloudinary();
  if (!cloudinary) {
    throw ApiError.serviceUnavailable(
      'IMAGE_UPLOAD_UNAVAILABLE',
      'Image uploads are not available right now. Submit the complaint without a photo.',
    );
  }

  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: COMPLAINT_IMAGE_FOLDER,
          public_id: `${name}-${randomImageSuffix()}`,
          resource_type: 'image',
          overwrite: false,
          // Cloudinary re-checks the format server-side.
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
          // Cap stored size; phones produce 4000px+ photos we don't need.
          transformation: [{ width: 2000, height: 2000, crop: 'limit' }],
          timeout: UPLOAD_TIMEOUT_MS,
        },
        (error, response) => {
          if (error || !response) reject(error ?? new Error('Empty upload response'));
          else resolve(response);
        },
      );
      stream.end(buffer);
    });

    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    console.error('[images] Upload failed:', describeCloudinaryError(err));
    throw ApiError.badGateway(
      'IMAGE_UPLOAD_FAILED',
      'We could not upload your photo. Please try again, or submit without a photo.',
    );
  }
}

/**
 * Delete an image. Best effort: returns false instead of throwing, because
 * it's used in cleanup paths where the main error matters more. Failures
 * are logged so an orphaned file can be removed by hand.
 */
export async function deleteImage(publicId: string): Promise<boolean> {
  const cloudinary = getCloudinary();
  if (!cloudinary) return false;

  try {
    const result = (await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image',
      invalidate: true, // purge CDN copies too
    })) as { result?: string };
    // "not found" means it's already gone, which is the outcome we wanted.
    return result.result === 'ok' || result.result === 'not found';
  } catch (err) {
    console.error(`[images] Delete failed for ${publicId}:`, describeCloudinaryError(err));
    return false;
  }
}
