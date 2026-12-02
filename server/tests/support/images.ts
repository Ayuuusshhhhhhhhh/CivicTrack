/**
 * Test images that Cloudinary will accept as real photos.
 *
 * A decodable JPEG is produced by uploading the 1x1 test PNG to the test
 * folder and downloading Cloudinary's own JPEG rendition of it, then the
 * PNG is deleted. Nothing outside civictrack-smoke/ is touched.
 */
import { COMPLAINT_IMAGE_FOLDER, getCloudinary } from '../../src/config/cloudinary.js';
import { TINY_PNG } from '../smoke/helpers.js';
import { assertIsolatedConfig } from './isolation.js';

let cached: Buffer | undefined;

export async function realTestJpeg(): Promise<Buffer> {
  if (cached) return cached;
  assertIsolatedConfig();
  const cloudinary = getCloudinary();
  if (!cloudinary) throw new Error('Cloudinary must be configured for photo tests');
  const png = await new Promise<{ public_id: string; secure_url: string }>((resolve, reject) =>
    cloudinary.uploader
      .upload_stream({ folder: COMPLAINT_IMAGE_FOLDER, resource_type: 'image' }, (e, r) =>
        e || !r ? reject(e) : resolve(r),
      )
      .end(TINY_PNG),
  );
  try {
    const res = await fetch(png.secure_url.replace(/\.png$/, '.jpg'));
    cached = Buffer.from(await res.arrayBuffer());
  } finally {
    await cloudinary.uploader.destroy(png.public_id, { invalidate: true });
  }
  return cached;
}

/** All Cloudinary public IDs under the test folder whose name starts with `prefix`. */
export async function testImagesWithPrefix(prefix: string): Promise<string[]> {
  assertIsolatedConfig();
  const res = (await getCloudinary()!.api.resources({
    type: 'upload',
    prefix: `${COMPLAINT_IMAGE_FOLDER}/${prefix}`,
    max_results: 100,
  })) as { resources: { public_id: string }[] };
  return res.resources.map((r) => r.public_id);
}
