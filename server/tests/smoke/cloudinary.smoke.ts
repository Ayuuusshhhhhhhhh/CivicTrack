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
await import('../support/testEnv.js');

const { env } = await import('../../src/config/env.js');
const { getCloudinary, COMPLAINT_IMAGE_FOLDER } = await import('../../src/config/cloudinary.js');
const { uploadImage, deleteImage, isImageStorageEnabled } =
  await import('../../src/services/imageStorage.service.js');
const { stripImageMetadata } = await import('../../src/utils/imageMetadata.js');
const { check, section, recordCrash, summary, TINY_PNG, EXIF_PROBE, withExifGps, hasExifMetadata } =
  await import('./helpers.js');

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
    'public ID is <folder>/complaints/<name>-<16 random URL-safe chars>',
    new RegExp(`^${COMPLAINT_IMAGE_FOLDER}/${name}-[A-Za-z0-9_-]{16}$`).test(stored.publicId),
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

  section('Photo metadata (EXIF / GPS)');
  await checkMetadataStripped(stored.url);

  section('Delete');
  check('deleteImage returns true', await deleteImage(stored.publicId));
  check('resource no longer exists', !(await resourceExists(stored.publicId)));
  check('deleting again is treated as success ("not found")', await deleteImage(stored.publicId));
}

/** Upload a raw buffer straight to Cloudinary (bypassing the app) to inspect what it parses. */
function rawUpload(buffer: Buffer, options: Record<string, unknown>) {
  return new Promise<{ public_id: string; image_metadata?: Record<string, string> }>(
    (resolve, reject) => {
      getCloudinary()!
        .uploader.upload_stream(
          { folder: COMPLAINT_IMAGE_FOLDER, resource_type: 'image', ...options },
          (error, result) => (error || !result ? reject(error) : resolve(result)),
        )
        .end(buffer);
    },
  );
}

/**
 * Phone photos carry EXIF, often including GPS coordinates of where they
 * were taken. Build a JPEG with a GPS block, prove Cloudinary can read that
 * block, then upload it through the app and check that neither the
 * delivered image nor the stored original keeps it.
 */
async function checkMetadataStripped(pngUrl: string) {
  const toDelete: string[] = [];
  try {
    // Cloudinary converts the uploaded PNG into a real baseline JPEG for us.
    const jpeg = Buffer.from(await (await fetch(pngUrl.replace(/\.png$/, '.jpg'))).arrayBuffer());
    check('test JPEG generated', jpeg[0] === 0xff && jpeg[1] === 0xd8);
    const withGps = withExifGps(jpeg);
    check('test JPEG carries the EXIF/GPS block locally', hasExifMetadata(withGps));

    const probe = await rawUpload(withGps, { image_metadata: true });
    toDelete.push(probe.public_id);
    const parsed = probe.image_metadata ?? {};
    check(
      'Cloudinary parses the test GPS block (so the test is meaningful)',
      Boolean(parsed.GPSLatitude) && parsed.Make === EXIF_PROBE,
      Object.keys(parsed).filter((k) => /GPS|Make/.test(k)),
    );

    // Same path as a real upload: the middleware strips, then the service uploads.
    const cleaned = stripImageMetadata(withGps, 'jpeg');
    check('stripper removes the EXIF/GPS block before upload', !hasExifMetadata(cleaned));
    const viaApp = await uploadImage(cleaned, `cloudinary-smoke-exif-${Date.now().toString(36)}`);
    toDelete.push(viaApp.publicId);
    const delivered = Buffer.from(await (await fetch(viaApp.url)).arrayBuffer());
    check('delivered photo has no EXIF/GPS metadata', !hasExifMetadata(delivered));
    const stored = (await getCloudinary()!.api.resource(viaApp.publicId, {
      image_metadata: true,
    })) as { image_metadata?: Record<string, string> };
    const storedKeys = Object.keys(stored.image_metadata ?? {});
    check(
      'stored original has no GPS or camera metadata',
      !storedKeys.some((k) => /^GPS/.test(k) || k === 'Make'),
      storedKeys.filter((k) => /GPS|Make/.test(k)),
    );
  } finally {
    for (const id of toDelete) await deleteImage(id);
  }
}

main()
  .catch(recordCrash)
  .finally(() => process.exit(summary()));
