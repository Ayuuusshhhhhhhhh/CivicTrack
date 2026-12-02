import { describe, expect, it } from 'vitest';
import { detectImageType } from '../../src/middleware/upload.js';
import { ImageParseError, stripImageMetadata } from '../../src/utils/imageMetadata.js';
import { TINY_PNG, hasExifMetadata, withExifGps } from '../smoke/helpers.js';

const segment = (marker: number, payload: Buffer) => {
  const header = Buffer.from([0xff, marker, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
};

/** A structurally valid JPEG: SOI, APP0 (JFIF), DQT, SOS + scan data, EOI. */
function fakeJpeg(extra: Buffer[] = []) {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'binary')),
    ...extra,
    segment(0xdb, Buffer.alloc(65, 1)),
    segment(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])),
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56]), // entropy-coded data with a stuffed 0xFF
    Buffer.from([0xff, 0xd9]),
  ]);
}

/** APP1 EXIF holding only an Orientation tag with the given value. */
function orientationApp1(value: number) {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'ascii'); // big-endian, unlike our own writer
  tiff.writeUInt16BE(0x2a, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8);
  tiff.writeUInt16BE(0x0112, 10);
  tiff.writeUInt16BE(3, 12);
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt16BE(value, 18);
  return segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]));
}

describe('stripImageMetadata: JPEG', () => {
  it('removes an EXIF block with GPS coordinates and camera make', () => {
    const withGps = withExifGps(fakeJpeg());
    expect(hasExifMetadata(withGps)).toBe(true);
    const stripped = stripImageMetadata(withGps, 'jpeg');
    expect(hasExifMetadata(stripped)).toBe(false);
    expect(detectImageType(stripped)).toBe('jpeg');
  });

  it('keeps image data, tables and JFIF byte-for-byte', () => {
    const original = fakeJpeg();
    expect(stripImageMetadata(withExifGps(original), 'jpeg').equals(original)).toBe(true);
  });

  it('removes XMP (APP1), IPTC (APP13) and comments', () => {
    const xmp = segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>', 'binary'));
    const iptc = segment(0xed, Buffer.from('Photoshop 3.0\0secret', 'binary'));
    const comment = segment(0xfe, Buffer.from('taken at 12 Lake Road', 'binary'));
    const stripped = stripImageMetadata(fakeJpeg([xmp, iptc, comment]), 'jpeg');
    expect(stripped.equals(fakeJpeg())).toBe(true);
  });

  it('keeps a non-default orientation as a minimal EXIF block (no other tags)', () => {
    const rotated = stripImageMetadata(fakeJpeg([orientationApp1(6)]), 'jpeg');
    expect(rotated.length).toBeGreaterThan(fakeJpeg().length);
    expect(rotated.includes(Buffer.from('Exif\0\0', 'binary'))).toBe(true);
    // Our block: little-endian TIFF, one Orientation entry with value 6.
    const at = rotated.indexOf(Buffer.from('Exif\0\0', 'binary')) + 6;
    expect(rotated.toString('ascii', at, at + 2)).toBe('II');
    expect(rotated.readUInt16LE(at + 8)).toBe(1);
    expect(rotated.readUInt16LE(at + 10)).toBe(0x0112);
    expect(rotated.readUInt16LE(at + 18)).toBe(6);
  });

  it('drops orientation 1 (normal) entirely', () => {
    expect(stripImageMetadata(fakeJpeg([orientationApp1(1)]), 'jpeg').equals(fakeJpeg())).toBe(
      true,
    );
  });

  it('rejects truncated or malformed files instead of uploading unknown bytes', () => {
    const jpeg = fakeJpeg();
    expect(() => stripImageMetadata(jpeg.subarray(0, 10), 'jpeg')).toThrow(ImageParseError);
    expect(() => stripImageMetadata(Buffer.from([0xff, 0xd8, 0x00, 0x01, 0, 0]), 'jpeg')).toThrow(
      ImageParseError,
    );
  });
});

describe('stripImageMetadata: PNG', () => {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
  };

  it('removes eXIf and text chunks and keeps the image', () => {
    const iendAt = TINY_PNG.length - 12;
    const withMeta = Buffer.concat([
      TINY_PNG.subarray(0, iendAt),
      chunk('tEXt', Buffer.from('GPS\0 20.29N 85.82E', 'binary')),
      chunk('eXIf', Buffer.from('MM\0*', 'binary')),
      TINY_PNG.subarray(iendAt),
    ]);
    const stripped = stripImageMetadata(withMeta, 'png');
    expect(stripped.equals(TINY_PNG)).toBe(true);
  });

  it('leaves a PNG without metadata unchanged', () => {
    expect(stripImageMetadata(TINY_PNG, 'png').equals(TINY_PNG)).toBe(true);
  });
});

describe('stripImageMetadata: WebP', () => {
  const chunk = (type: string, data: Buffer) => {
    const header = Buffer.alloc(8);
    header.write(type, 0, 'ascii');
    header.writeUInt32LE(data.length, 4);
    return Buffer.concat([header, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
  };
  const riff = (body: Buffer) => {
    const header = Buffer.alloc(12);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(body.length + 4, 4);
    header.write('WEBP', 8, 'ascii');
    return Buffer.concat([header, body]);
  };

  it('removes EXIF and XMP chunks and clears their VP8X flags', () => {
    const vp8x = Buffer.alloc(10);
    vp8x[0] = 0b0000_1100; // EXIF + XMP flags set
    const image = chunk('VP8L', Buffer.from([0x2f, 1, 2, 3, 4]));
    const input = riff(
      Buffer.concat([
        chunk('VP8X', vp8x),
        image,
        chunk('EXIF', Buffer.from('Exif\0\0GPS', 'binary')),
        chunk('XMP ', Buffer.from('<x/>')),
      ]),
    );
    const stripped = stripImageMetadata(input, 'webp');
    expect(detectImageType(stripped)).toBe('webp');
    expect(stripped.includes(Buffer.from('EXIF'))).toBe(false);
    expect(stripped.includes(Buffer.from('XMP '))).toBe(false);
    expect(stripped.includes(image)).toBe(true);
    expect(stripped[20]! & 0b1100).toBe(0);
    expect(stripped.readUInt32LE(4)).toBe(stripped.length - 8);
  });
});

describe('detectImageType', () => {
  it('detects by magic bytes, not by name or declared type', () => {
    expect(detectImageType(TINY_PNG)).toBe('png');
    expect(detectImageType(fakeJpeg())).toBe('jpeg');
    expect(detectImageType(Buffer.from('This is plain text pretending to be a PNG.'))).toBeNull();
    expect(detectImageType(Buffer.from('MZ\x90\0', 'binary'))).toBeNull();
  });
});
