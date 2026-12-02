import type { RequestHandler } from 'express';
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';
import { ImageParseError, stripImageMetadata } from '../utils/imageMetadata.js';

/**
 * Complaint photo upload (multipart field "image").
 *
 * - Memory storage: the file never touches disk (hosting filesystems are
 *   ephemeral anyway) and goes straight from RAM to Cloudinary.
 * - Limits: one file, 5 MB, a handful of small text fields. Multer stops
 *   reading as soon as a limit is hit, so a 1 GB upload can't fill memory.
 * - Type check happens twice: the declared MIME type (cheap, set by the
 *   client) in fileFilter, then the file's actual first bytes after upload.
 */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const invalidType = () =>
  new ApiError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG or WebP images are allowed');

const multerUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
    fields: 10,
    fieldSize: 10 * 1024, // per text field; description max is 2000 chars
    parts: 12,
  },
  fileFilter: (_req, file, callback) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) callback(null, true);
    else callback(invalidType());
  },
});

/**
 * Detect the real format from the file signature ("magic bytes").
 * A renamed .exe with Content-Type: image/png fails here.
 */
export type ImageType = 'jpeg' | 'png' | 'webp';

export function detectImageType(buffer: Buffer): ImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }
  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length >= 8 && pngSignature.every((byte, i) => buffer[i] === byte)) {
    return 'png';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

/** Translate Multer's own errors into our ApiError responses. */
function toApiError(err: unknown): unknown {
  if (!(err instanceof multer.MulterError)) return err;
  switch (err.code) {
    case 'LIMIT_FILE_SIZE':
      return ApiError.payloadTooLarge(
        `Image must be ${MAX_IMAGE_BYTES / (1024 * 1024)} MB or smaller`,
      );
    case 'LIMIT_FILE_COUNT':
      return ApiError.badRequest('Only one image can be attached');
    case 'LIMIT_UNEXPECTED_FILE':
      return ApiError.badRequest(`Unexpected file field "${err.field}". Use "image".`);
    default:
      return ApiError.badRequest('The upload could not be processed');
  }
}

/**
 * Parse an optional single image from multipart requests. JSON requests
 * pass straight through (multer only handles multipart/form-data).
 *
 * After the type check, EXIF/GPS and other metadata are removed from the
 * buffer (utils/imageMetadata.ts), so location data never reaches
 * Cloudinary. A file that can't be parsed is rejected as an invalid image.
 */
export const uploadComplaintImage: RequestHandler = (req, res, next) => {
  multerUpload.single('image')(req, res, (err?: unknown) => {
    if (err) return next(toApiError(err));
    if (!req.file) return next();
    const type = detectImageType(req.file.buffer);
    if (!type) return next(invalidType());
    try {
      req.file.buffer = stripImageMetadata(req.file.buffer, type);
      req.file.size = req.file.buffer.length;
    } catch (parseError) {
      if (parseError instanceof ImageParseError) return next(invalidType());
      return next(parseError);
    }
    next();
  });
};
