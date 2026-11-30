/**
 * Cloudinary integration smoke test (real account, no database).
 *
 *   npm run test:smoke:cloudinary -w server
 *
 * Uploads a 1x1 PNG through the app's own imageStorage service, checks the
 * returned URL and public ID, downloads it, deletes it, and confirms it's
 * gone. Uses the "civictrack-smoke" folder so test files never mix with real
 * complaint photos. No credential values are printed.
 */
process.env.CLOUDINARY_FOLDER = 'civictrack-smoke';

const { env } = await import('../../src/config/env.js');
const { getCloudinary, COMPLAINT_IMAGE_FOLDER } = await import('../../src/config/cloudinary.js');
const { uploadImage, deleteImage, isImageStorageEnabled } =
  await import('../../src/services/imageStorage.service.js');
const { check, section, recordCrash, summary, TINY_PNG } = await import('./helpers.js');

async function resourceExists(publicId: string): Promise<boolean> {
  try {
    await getCloudinary()!.api.resource(publicId, { resource_type: 'image' });
    return true;
  } catch (err) {
    const code = (err as { error?: { http_code?: number } }).error?.http_code;
    if (code === 404) return false;
    throw err;
  }
}

async function main() {
  section('Configuration');
  check('all three CLOUDINARY_* variables are set', env.isCloudinaryConfigured);
  if (!env.isCloudinaryConfigured) return;
  check('image storage enabled', isImageStorageEnabled());
  const ping = (await getCloudinary()!.api.ping()) as { status?: string };
  check('credentials authenticate (api.ping)', ping.status === 'ok');

  section('Upload');
  const name = `cloudinary-smoke-${Date.now().toString(36)}`;
  const stored = await uploadImage(TINY_PNG, name);
  const url = new URL(stored.url);
  check(
    'URL is https on res.cloudinary.com',
    url.protocol === 'https:' && url.host === 'res.cloudinary.com',
    stored.url.replace(env.CLOUDINARY_CLOUD_NAME ?? '', '<cloud>'),
  );
  check(
    'URL belongs to the configured cloud',
    url.pathname.startsWith(`/${env.CLOUDINARY_CLOUD_NAME}/image/upload/`),
  );
  check(
    'public ID is <folder>/complaints/<name>',
    stored.publicId === `${COMPLAINT_IMAGE_FOLDER}/${name}`,
    stored.publicId,
  );
  check('URL contains the public ID', stored.url.includes(stored.publicId));

  const download = await fetch(stored.url);
  check(
    'uploaded image is downloadable (200, image/*)',
    download.status === 200 && (download.headers.get('content-type') ?? '').startsWith('image/'),
    download.status,
  );
  check('resource exists via Admin API', await resourceExists(stored.publicId));

  section('Delete');
  check('deleteImage returns true', await deleteImage(stored.publicId));
  check('resource no longer exists', !(await resourceExists(stored.publicId)));
  check('deleting again is treated as success ("not found")', await deleteImage(stored.publicId));
}

main()
  .catch(recordCrash)
  .finally(() => process.exit(summary()));
