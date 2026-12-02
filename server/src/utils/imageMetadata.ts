/**
 * Remove metadata from uploaded photos before they leave the server.
 *
 * Phone cameras embed EXIF, which often includes the GPS position where the
 * photo was taken, plus camera serial numbers and timestamps. Complaint
 * photos are shown to admins and stored on a CDN, so that data must not be
 * kept. Cloudinary preserves it by default (verified in
 * tests/smoke/cloudinary.smoke.ts), so we strip it ourselves.
 *
 * - JPEG: drops APP1 (EXIF and XMP), APP13 (IPTC/Photoshop) and comment
 *   segments. The EXIF Orientation value, if not "normal", is written back
 *   as a minimal EXIF block containing only that tag, so portrait photos
 *   still display upright.
 * - PNG: drops eXIf, tEXt, zTXt, iTXt and tIME chunks.
 * - WebP: drops EXIF and XMP chunks and clears their flags in VP8X.
 *
 * Image data and colour information (ICC profiles, JFIF, Adobe markers) are
 * copied unchanged. A file whose structure can't be parsed is rejected
 * rather than uploaded with unknown contents.
 */
import type { ImageType } from '../middleware/upload.js';

export class ImageParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageParseError';
  }
}

export function stripImageMetadata(buffer: Buffer, type: ImageType): Buffer {
  switch (type) {
    case 'jpeg':
      return stripJpeg(buffer);
    case 'png':
      return stripPng(buffer);
    case 'webp':
      return stripWebp(buffer);
  }
}

/* ---------------------------------- JPEG ---------------------------------- */

const JPEG_DROP = new Set([0xe1, 0xed, 0xfe]); // APP1, APP13, COM

function stripJpeg(input: Buffer): Buffer {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) {
    throw new ImageParseError('not a JPEG');
  }
  const kept: Buffer[] = [input.subarray(0, 2)];
  let orientation = 1;
  let insertAt = 1; // after SOI, or after APP0 (JFIF) if present
  let pos = 2;
  for (;;) {
    if (pos + 4 > input.length || input[pos] !== 0xff) throw new ImageParseError('bad JPEG marker');
    let marker = input[pos + 1]!;
    // Fill bytes (0xFF 0xFF ...) may precede a marker.
    while (marker === 0xff && pos + 2 < input.length) {
      pos++;
      marker = input[pos + 1]!;
    }
    if (marker === 0xd9) {
      kept.push(input.subarray(pos, pos + 2));
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      kept.push(input.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    const length = input.readUInt16BE(pos + 2);
    const end = pos + 2 + length;
    if (length < 2 || end > input.length) throw new ImageParseError('truncated JPEG segment');
    const segment = input.subarray(pos, end);
    if (marker === 0xda) {
      // Start of scan: everything from here on is image data (plus any
      // later tables and scans). Copy the rest verbatim.
      kept.push(input.subarray(pos));
      break;
    }
    if (marker === 0xe1) {
      const found = readExifOrientation(segment.subarray(4));
      if (found) orientation = found;
    }
    if (!JPEG_DROP.has(marker)) {
      kept.push(segment);
      if (marker === 0xe0 && kept.length === 2) insertAt = 2;
    }
    pos = end;
  }
  if (orientation !== 1) kept.splice(insertAt, 0, orientationExif(orientation));
  return Buffer.concat(kept);
}

/** Read the Orientation tag (0x0112) from an APP1 payload, if it is EXIF. */
function readExifOrientation(payload: Buffer): number | null {
  if (payload.length < 14 || payload.toString('binary', 0, 6) !== 'Exif\0\0') return null;
  const tiff = payload.subarray(6);
  const order = tiff.toString('ascii', 0, 2);
  if (order !== 'II' && order !== 'MM') return null;
  const le = order === 'II';
  const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  try {
    const ifd = u32(4);
    const count = u16(ifd);
    for (let i = 0; i < count; i++) {
      const entry = ifd + 2 + i * 12;
      if (u16(entry) === 0x0112) {
        const value = u16(entry + 8);
        return value >= 1 && value <= 8 ? value : null;
      }
    }
  } catch {
    // Malformed EXIF: treat as no orientation; the block is dropped anyway.
  }
  return null;
}

/** A minimal APP1 EXIF segment holding only the Orientation tag. */
function orientationExif(orientation: number): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write('II', 0, 'ascii');
  tiff.writeUInt16LE(0x2a, 2);
  tiff.writeUInt32LE(8, 4); // IFD0 offset
  tiff.writeUInt16LE(1, 8); // one entry
  tiff.writeUInt16LE(0x0112, 10); // Orientation
  tiff.writeUInt16LE(3, 12); // SHORT
  tiff.writeUInt32LE(1, 14); // count
  tiff.writeUInt16LE(orientation, 18);
  tiff.writeUInt32LE(0, 22); // no next IFD
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

/* ----------------------------------- PNG ---------------------------------- */

const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripPng(input: Buffer): Buffer {
  const kept: Buffer[] = [input.subarray(0, 8)];
  let pos = 8;
  while (pos < input.length) {
    if (pos + 12 > input.length) throw new ImageParseError('truncated PNG chunk');
    const length = input.readUInt32BE(pos);
    const type = input.toString('ascii', pos + 4, pos + 8);
    const end = pos + 12 + length;
    if (end > input.length) throw new ImageParseError('truncated PNG chunk');
    if (!PNG_DROP.has(type)) kept.push(input.subarray(pos, end));
    pos = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(kept);
}

/* ---------------------------------- WebP ---------------------------------- */

const WEBP_DROP = new Set(['EXIF', 'XMP ']);

function stripWebp(input: Buffer): Buffer {
  if (input.length < 12) throw new ImageParseError('truncated WebP');
  const chunks: Buffer[] = [];
  let pos = 12;
  const riffEnd = Math.min(input.length, 8 + input.readUInt32LE(4));
  while (pos < riffEnd) {
    if (pos + 8 > riffEnd) throw new ImageParseError('truncated WebP chunk');
    const type = input.toString('ascii', pos, pos + 4);
    const size = input.readUInt32LE(pos + 4);
    const end = pos + 8 + size + (size % 2); // chunks are padded to even sizes
    if (end > riffEnd + 1) throw new ImageParseError('truncated WebP chunk');
    if (!WEBP_DROP.has(type)) {
      const chunk = Buffer.from(input.subarray(pos, Math.min(end, riffEnd)));
      // VP8X flags byte: bit 3 = EXIF present, bit 2 = XMP present.
      if (type === 'VP8X' && chunk.length > 8) chunk[8] = chunk[8]! & ~0b1100;
      chunks.push(chunk);
    }
    pos = end;
  }
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, body]);
}
