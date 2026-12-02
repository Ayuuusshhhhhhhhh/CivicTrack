/**
 * Complaint submission idempotency, citizen stats, list summaries and photo
 * privacy, through the real Express app on the isolated test data
 * (civictrack_smoke + the civictrack-smoke Cloudinary folder).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getCloudinary } from '../../src/config/cloudinary.js';
import { Complaint } from '../../src/models/Complaint.js';
import { assertIsolated } from '../support/isolation.js';
import { realTestJpeg, testImagesWithPrefix } from '../support/images.js';
import { api, createUser, setUpTestDatabase, tearDownTestDatabase } from '../support/testApp.js';
import { TINY_PNG, hasExifMetadata, withExifGps } from '../smoke/helpers.js';

const fields = (overrides: Record<string, string> = {}) => ({
  title: 'Streetlight out on Lake Road',
  description: 'The streetlight outside number 12 has been dark for a week now.',
  category: 'streetlight',
  address: '12 Lake Road, Ward 4',
  ...overrides,
});

let citizen: Awaited<ReturnType<typeof createUser>>;
let other: Awaited<ReturnType<typeof createUser>>;
let admin: Awaited<ReturnType<typeof createUser>>;

beforeAll(async () => {
  await setUpTestDatabase({ cloudinary: true });
  [citizen, other, admin] = await Promise.all([
    createUser('citizen', 'Asha Citizen'),
    createUser('citizen', 'Ravi Citizen'),
    createUser('admin', 'Priya Admin'),
  ]);
});
// A new citizen per test: the complaint-creation limiter (20 per citizen
// per hour) is real and in effect here, and no test should depend on how
// many submissions earlier tests made.
beforeEach(async () => {
  citizen = await createUser('citizen', 'Asha Citizen');
});
afterAll(async () => {
  await tearDownTestDatabase({ cloudinary: true });
});

function submitJson(token: string, body: Record<string, string>, key?: string) {
  const req = api().post('/api/complaints').set('Authorization', `Bearer ${token}`);
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
}

function submitWithPhoto(token: string, body: Record<string, string>, photo: Buffer, key?: string) {
  const req = api().post('/api/complaints').set('Authorization', `Bearer ${token}`);
  if (key) req.set('Idempotency-Key', key);
  for (const [k, v] of Object.entries(body)) req.field(k, v);
  return req.attach('image', photo, { filename: 'photo.jpg', contentType: 'image/jpeg' });
}

const countFor = (userId: string) => Complaint.countDocuments({ citizen: userId });

describe('idempotent submission (no photo)', () => {
  it('a retry with the same key returns the original complaint instead of a duplicate', async () => {
    const key = crypto.randomUUID();
    const before = await countFor(citizen.id);
    const first = await submitJson(citizen.token, fields(), key);
    const retry = await submitJson(citizen.token, fields(), key);
    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(retry.body.data.complaint.complaintId).toBe(first.body.data.complaint.complaintId);
    expect(retry.body.data.complaint).toEqual(first.body.data.complaint);
    expect(await countFor(citizen.id)).toBe(before + 1);
  });

  it('never exposes the key or fingerprint in responses', async () => {
    const res = await submitJson(
      citizen.token,
      fields({ title: 'Key not leaked here' }),
      crypto.randomUUID(),
    );
    expect(res.text).not.toMatch(/submissionKey|submissionHash/);
    const detail = await api()
      .get(`/api/complaints/${res.body.data.complaint.complaintId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(detail.text).not.toMatch(/submissionKey|submissionHash/);
  });

  it('treats whitespace-only differences as the same submission (fields are trimmed first)', async () => {
    const key = crypto.randomUUID();
    const first = await submitJson(citizen.token, fields({ title: 'Trimmed title here' }), key);
    const retry = await submitJson(citizen.token, fields({ title: '  Trimmed title here  ' }), key);
    expect(retry.status).toBe(200);
    expect(retry.body.data.complaint.complaintId).toBe(first.body.data.complaint.complaintId);
  });

  it('rejects the same key with different content (422) and stores nothing new', async () => {
    const key = crypto.randomUUID();
    await submitJson(citizen.token, fields(), key);
    const before = await countFor(citizen.id);
    const changed = await submitJson(citizen.token, fields({ address: '99 Other Street' }), key);
    expect(changed.status).toBe(422);
    expect(changed.body.error.code).toBe('IDEMPOTENCY_KEY_MISMATCH');
    expect(await countFor(citizen.id)).toBe(before);
  });

  it('scopes keys to the citizen: another citizen with the same key gets their own complaint', async () => {
    const key = crypto.randomUUID();
    const mine = await submitJson(citizen.token, fields(), key);
    const theirs = await submitJson(other.token, fields(), key);
    expect(mine.status).toBe(201);
    expect(theirs.status).toBe(201);
    expect(theirs.body.data.complaint.complaintId).not.toBe(mine.body.data.complaint.complaintId);
  });

  it('simultaneous requests with one key create exactly one complaint, and all get it back', async () => {
    const key = crypto.randomUUID();
    const before = await countFor(citizen.id);
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        submitJson(citizen.token, fields({ title: 'Raced submission' }), key),
      ),
    );
    const ids = new Set(results.map((r) => r.body.data?.complaint?.complaintId));
    expect(results.every((r) => r.status === 201 || r.status === 200)).toBe(true);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(ids.size).toBe(1);
    expect(await countFor(citizen.id)).toBe(before + 1);
  });

  it('without a key, every request still creates a complaint (unchanged behaviour)', async () => {
    const before = await countFor(citizen.id);
    await submitJson(citizen.token, fields({ title: 'No key one' }));
    await submitJson(citizen.token, fields({ title: 'No key one' }));
    expect(await countFor(citizen.id)).toBe(before + 2);
  });

  it.each(['short', 'x'.repeat(129), 'bad key with spaces!!'])(
    'rejects a malformed key %j with 422 before doing anything',
    async (key) => {
      const before = await countFor(citizen.id);
      const res = await submitJson(citizen.token, fields(), key);
      expect(res.status).toBe(422);
      expect(res.body.error.details[0].field).toBe('headers.idempotency-key');
      expect(await countFor(citizen.id)).toBe(before);
    },
  );

  it('keeps working with older complaints that have no key (partial unique index)', async () => {
    assertIsolated();
    // Two keyless complaints for the same citizen, inserted the way pre-Phase 7 data looks.
    const legacy = (n: number) => ({
      complaintId: `CIV-2025-90000${n}`,
      citizen: citizen.user._id,
      ...fields({ title: `Legacy complaint ${n}` }),
      status: 'pending',
      assignedDepartment: null,
      statusHistory: [],
      createdAt: new Date('2025-06-01'),
      updatedAt: new Date('2025-06-01'),
    });
    await Complaint.collection.insertMany([legacy(1), legacy(2)]);
    const indexes = await Complaint.collection.indexes();
    const unique = indexes.find((i) => i.name === 'citizen_submissionKey_unique');
    expect(unique?.unique).toBe(true);
    expect(unique?.partialFilterExpression).toEqual({ submissionKey: { $type: 'string' } });
    const res = await submitJson(
      citizen.token,
      fields({ title: 'After legacy data' }),
      crypto.randomUUID(),
    );
    expect(res.status).toBe(201);
  });
});

describe('idempotent submission with a photo', () => {
  it('uploads once; a retry is answered without uploading again', async () => {
    const jpeg = await realTestJpeg();
    const key = crypto.randomUUID();
    const first = await submitWithPhoto(
      citizen.token,
      fields({ title: 'Photo retry test' }),
      jpeg,
      key,
    );
    expect(first.status).toBe(201);
    const id = first.body.data.complaint.complaintId as string;
    const retry = await submitWithPhoto(
      citizen.token,
      fields({ title: 'Photo retry test' }),
      jpeg,
      key,
    );
    expect(retry.status).toBe(200);
    expect(retry.body.data.complaint.imageUrl).toBe(first.body.data.complaint.imageUrl);
    expect(await testImagesWithPrefix(id)).toHaveLength(1);
  });

  it('a different photo under the same key is a mismatch (422)', async () => {
    const jpeg = await realTestJpeg();
    const key = crypto.randomUUID();
    await submitWithPhoto(citizen.token, fields({ title: 'Photo mismatch test' }), jpeg, key);
    const res = await api()
      .post('/api/complaints')
      .set('Authorization', `Bearer ${citizen.token}`)
      .set('Idempotency-Key', key)
      .field(fields({ title: 'Photo mismatch test' }))
      .attach('image', TINY_PNG, { filename: 'other.png', contentType: 'image/png' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_MISMATCH');
  });

  it('the same photo with different metadata is the same submission (metadata is stripped first)', async () => {
    const jpeg = await realTestJpeg();
    const key = crypto.randomUUID();
    const first = await submitWithPhoto(
      citizen.token,
      fields({ title: 'Metadata retry' }),
      jpeg,
      key,
    );
    const retry = await submitWithPhoto(
      citizen.token,
      fields({ title: 'Metadata retry' }),
      withExifGps(jpeg),
      key,
    );
    expect(retry.status).toBe(200);
    expect(retry.body.data.complaint.complaintId).toBe(first.body.data.complaint.complaintId);
  });

  it('simultaneous photo submissions leave one complaint and no orphaned images', async () => {
    const jpeg = await realTestJpeg();
    const key = crypto.randomUUID();
    const title = 'Concurrent photo submission';
    const results = await Promise.all(
      Array.from({ length: 4 }, () => submitWithPhoto(citizen.token, fields({ title }), jpeg, key)),
    );
    const ids = new Set(results.map((r) => r.body.data?.complaint?.complaintId));
    expect(ids.size).toBe(1);
    expect(await Complaint.countDocuments({ citizen: citizen.id, title })).toBe(1);

    // Every losing request reserved its own complaint ID and uploaded under
    // it; all of those uploads must have been deleted again.
    const stored = await Complaint.findOne({ citizen: citizen.id, title })
      .select('imagePublicId')
      .lean();
    const year = new Date().getUTCFullYear();
    const all = await testImagesWithPrefix(`CIV-${year}-`);
    const winner = stored!.imagePublicId!;
    const liveIds = new Set(
      (
        await Complaint.find({ imagePublicId: { $ne: null } })
          .select('imagePublicId')
          .lean()
      ).map((c) => c.imagePublicId),
    );
    expect(all).toContain(winner);
    expect(all.filter((p) => !liveIds.has(p))).toEqual([]);
  });
});

describe('submission rate limit', () => {
  it('allows 20 complaints per citizen per hour, then 429; other citizens are unaffected', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) {
      statuses.push((await submitJson(citizen.token, fields({ title: `Limit test ${i}` }))).status);
    }
    expect(statuses.slice(0, 20).every((s) => s === 201)).toBe(true);
    expect(statuses[20]).toBe(429);
    expect((await submitJson(other.token, fields({ title: 'Other citizen' }))).status).toBe(201);
  });
});

describe('photo privacy', () => {
  it('strips EXIF/GPS from uploads and uses an unguessable public ID', async () => {
    const withGps = withExifGps(await realTestJpeg());
    expect(hasExifMetadata(withGps)).toBe(true);
    const res = await submitWithPhoto(
      citizen.token,
      fields({ title: 'GPS photo upload' }),
      withGps,
    );
    expect(res.status).toBe(201);
    const { complaintId, imageUrl } = res.body.data.complaint as {
      complaintId: string;
      imageUrl: string;
    };
    expect(imageUrl).toMatch(new RegExp(`/${complaintId}-[A-Za-z0-9_-]{16}\\.jpg$`));

    const delivered = Buffer.from(await (await fetch(imageUrl)).arrayBuffer());
    expect(hasExifMetadata(delivered)).toBe(false);
    const doc = await Complaint.findOne({ complaintId }).select('imagePublicId').lean();
    const resource = (await getCloudinary()!.api.resource(doc!.imagePublicId!, {
      image_metadata: true,
    })) as { image_metadata?: Record<string, string> };
    expect(Object.keys(resource.image_metadata ?? {}).filter((k) => /^GPS|^Make$/.test(k))).toEqual(
      [],
    );
  });

  it('rejects a file that claims to be JPEG but has a corrupt structure', async () => {
    const corrupt = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('not really')]);
    const res = await submitWithPhoto(citizen.token, fields({ title: 'Corrupt photo' }), corrupt);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE_TYPE');
  });
});

describe('citizen stats endpoint', () => {
  it('counts only the caller’s complaints by status in one request', async () => {
    const fresh = await createUser('citizen');
    for (const title of ['Stats one here', 'Stats two here', 'Stats three']) {
      await submitJson(fresh.token, fields({ title }));
    }
    const res = await api()
      .get('/api/complaints/my/stats')
      .set('Authorization', `Bearer ${fresh.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.stats).toEqual({
      total: 3,
      byStatus: { pending: 3, in_progress: 0, resolved: 0, rejected: 0 },
    });
  });

  it('is citizen-only (admin -> 403, anonymous -> 401)', async () => {
    expect(
      (await api().get('/api/complaints/my/stats').set('Authorization', `Bearer ${admin.token}`))
        .status,
    ).toBe(403);
    expect((await api().get('/api/complaints/my/stats')).status).toBe(401);
  });
});

describe('list responses', () => {
  it('citizen and admin lists omit description and history; details keep them', async () => {
    const mine = await api()
      .get('/api/complaints/my?limit=5')
      .set('Authorization', `Bearer ${citizen.token}`);
    const all = await api()
      .get('/api/complaints?limit=5')
      .set('Authorization', `Bearer ${admin.token}`);
    for (const item of [...mine.body.data.complaints, ...all.body.data.complaints]) {
      expect(item).not.toHaveProperty('description');
      expect(item).not.toHaveProperty('statusHistory');
      expect(item).toHaveProperty('title');
      expect(item).toHaveProperty('address');
    }
    const row = all.body.data.complaints[0];
    expect(row.citizen).toEqual({
      id: expect.any(String),
      name: expect.any(String),
      email: expect.any(String),
    });
    expect(row).not.toHaveProperty('imagePublicId');

    const detail = await api()
      .get(`/api/complaints/${row.complaintId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(detail.body.data.complaint.description).toEqual(expect.any(String));
    expect(detail.body.data.complaint.statusHistory.length).toBeGreaterThan(0);
  });

  it('finds a complaint by its full ID, case-insensitively', async () => {
    const created = await submitJson(citizen.token, fields({ title: 'Find me by ID' }));
    const id = created.body.data.complaint.complaintId as string;
    const res = await api()
      .get(`/api/complaints?search=${id.toLowerCase()}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(res.body.meta.total).toBe(1);
    expect(res.body.data.complaints[0].complaintId).toBe(id);
  });

  it('rejects loose dates in admin filters', async () => {
    for (const value of ['5', '2026-02-31', 'yesterday']) {
      const res = await api()
        .get(`/api/complaints?from=${value}`)
        .set('Authorization', `Bearer ${admin.token}`);
      expect(res.status).toBe(422);
    }
  });
});
