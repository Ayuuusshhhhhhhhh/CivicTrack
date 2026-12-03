/**
 * Demo mode: the seed is idempotent and complete, the demo admin sees only
 * synthetic data and can't change anything, and the shared demo citizen
 * can't upload photos or grow the database without bound.
 * Runs on civictrack_smoke + civictrack-smoke only.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  DEPARTMENTS,
} from '../../src/constants/complaints.js';
import { DEMO_COMPLAINTS } from '../../src/demo/demoData.js';
import { seedDemo, type SeedReport } from '../../src/demo/seedDemo.js';
import { Complaint } from '../../src/models/Complaint.js';
import { User } from '../../src/models/User.js';
import { DEMO_CITIZEN_COMPLAINT_CAP } from '../../src/services/demo.js';
import { assertIsolated } from '../support/isolation.js';
import { testImagesWithPrefix } from '../support/images.js';
import {
  PASSWORD,
  api,
  createUser,
  setUpTestDatabase,
  tearDownTestDatabase,
} from '../support/testApp.js';
import { TINY_PNG } from '../smoke/helpers.js';

const accounts = {
  adminEmail: 'reviewer@demo.civictrack.example',
  adminPassword: 'Demo-review-2026',
  citizenEmail: 'citizen@demo.civictrack.example',
  citizenPassword: 'Demo-citizen-2026',
};
const quiet = () => undefined;

let first: SeedReport;
let second: SeedReport;
let imagesAfterFirst: string[];
let demoAdminToken = '';
let demoCitizenToken = '';
let realAdmin: Awaited<ReturnType<typeof createUser>>;
let realComplaintId = '';

async function login(email: string, password: string) {
  const res = await api().post('/api/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return res.body.data as { token: string; user: { isDemo: boolean; role: string } };
}

beforeAll(async () => {
  await setUpTestDatabase({ cloudinary: true });
  first = await seedDemo(accounts, quiet);
  imagesAfterFirst = await testImagesWithPrefix('CIV-');
  second = await seedDemo(accounts, quiet);

  realAdmin = await createUser('admin', 'Real Admin');
  const realCitizen = await createUser('citizen', 'Real Resident');
  const created = await api()
    .post('/api/complaints')
    .set('Authorization', `Bearer ${realCitizen.token}`)
    .send({
      title: 'Real complaint with personal details',
      description: 'This one belongs to a real resident and must stay invisible to the demo.',
      category: 'garbage',
      address: '1 Private Street',
    });
  realComplaintId = created.body.data.complaint.complaintId;
  demoAdminToken = (await login(accounts.adminEmail, accounts.adminPassword)).token;
  demoCitizenToken = (await login(accounts.citizenEmail, accounts.citizenPassword)).token;
}, 600_000);

afterAll(async () => {
  await tearDownTestDatabase({ cloudinary: true });
});

describe('demo seed', () => {
  it('creates the full synthetic dataset once', async () => {
    expect(first.complaintsCreated).toBe(DEMO_COMPLAINTS.length);
    expect(first.photosUploaded).toBe(DEMO_COMPLAINTS.filter((c) => c.photo).length);
    expect(await Complaint.countDocuments({ isDemo: true })).toBe(DEMO_COMPLAINTS.length);
  });

  it('is idempotent: a second run creates and uploads nothing', async () => {
    expect(second).toEqual({
      usersCreated: 0,
      complaintsCreated: 0,
      complaintsExisting: DEMO_COMPLAINTS.length,
      photosUploaded: 0,
    });
    expect((await testImagesWithPrefix('CIV-')).sort()).toEqual(imagesAfterFirst.sort());
  });

  it('covers every category, department and status over the last 60 days', async () => {
    const docs = await Complaint.find({ isDemo: true }).lean();
    expect(new Set(docs.map((d) => d.category))).toEqual(new Set(COMPLAINT_CATEGORIES));
    expect(new Set(docs.map((d) => d.status))).toEqual(new Set(COMPLAINT_STATUSES));
    expect(new Set(docs.map((d) => d.assignedDepartment).filter(Boolean))).toEqual(
      new Set(DEPARTMENTS),
    );
    const oldest = Math.min(...docs.map((d) => d.createdAt.getTime()));
    expect(Date.now() - oldest).toBeLessThanOrEqual(61 * 24 * 3600 * 1000);
    expect(Date.now() - oldest).toBeGreaterThan(50 * 24 * 3600 * 1000);
    for (const d of docs) {
      expect(d.statusHistory.at(-1)?.toStatus).toBe(d.status);
      for (const h of d.statusHistory) {
        expect(h.changedAt.getTime()).toBeGreaterThanOrEqual(d.createdAt.getTime());
        expect(h.changedAt.getTime()).toBeLessThanOrEqual(Date.now());
      }
      if (d.status === 'rejected') expect(d.adminRemarks).toBeTruthy();
    }
  });

  it('refuses to adopt an existing normal account as a demo account', async () => {
    const normal = await createUser('citizen');
    await expect(seedDemo({ ...accounts, citizenEmail: normal.email }, quiet)).rejects.toThrow(
      /Refusing to change it/,
    );
    expect((await User.findById(normal.id).lean())?.isDemo).toBe(false);
  });
});

describe('demo admin: synthetic data only, read-only', () => {
  it('is reported as a demo admin by /auth/me', async () => {
    const me = await api().get('/api/auth/me').set('Authorization', `Bearer ${demoAdminToken}`);
    expect(me.body.data.user).toMatchObject({ role: 'admin', isDemo: true });
  });

  it('lists only synthetic complaints with synthetic residents', async () => {
    const res = await api()
      .get('/api/complaints?limit=50')
      .set('Authorization', `Bearer ${demoAdminToken}`);
    expect(res.body.meta.total).toBe(DEMO_COMPLAINTS.length);
    const ids = res.body.data.complaints.map((c: { complaintId: string }) => c.complaintId);
    expect(ids).not.toContain(realComplaintId);
    for (const c of res.body.data.complaints) {
      expect(c.citizen.email).toMatch(/@demo\.civictrack\.example$/);
    }
    // Search can't reach real records either.
    const search = await api()
      .get(`/api/complaints?search=${realComplaintId}`)
      .set('Authorization', `Bearer ${demoAdminToken}`);
    expect(search.body.meta.total).toBe(0);
  });

  it('gets 404 for a real complaint, like a missing one', async () => {
    const res = await api()
      .get(`/api/complaints/${realComplaintId}`)
      .set('Authorization', `Bearer ${demoAdminToken}`);
    expect(res.status).toBe(404);
    expect(res.text).not.toMatch(/Private Street|Real Resident/);
  });

  it('stats and analytics count synthetic complaints only', async () => {
    const stats = await api()
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${demoAdminToken}`);
    expect(stats.body.data.stats.total).toBe(DEMO_COMPLAINTS.length);
    const realStats = await api()
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${realAdmin.token}`);
    expect(realStats.body.data.stats.total).toBe(DEMO_COMPLAINTS.length + 1);

    const today = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - 70 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const analytics = await api()
      .get(`/api/admin/analytics?from=${from}&to=${today}&tz=UTC`)
      .set('Authorization', `Bearer ${demoAdminToken}`);
    expect(analytics.body.data.analytics.totals.submitted).toBe(DEMO_COMPLAINTS.length);
  });

  it.each([
    ['status', { status: 'rejected', remarks: 'Trying to change it' }],
    ['assign', { department: 'sanitation' }],
    ['remarks', { remarks: 'Trying to change it' }],
  ])('PATCH %s -> 403 DEMO_READ_ONLY and nothing changes', async (action, body) => {
    const target = await Complaint.findOne({ isDemo: true, status: 'pending' }).lean();
    const res = await api()
      .patch(`/api/complaints/${target!.complaintId}/${action}`)
      .set('Authorization', `Bearer ${demoAdminToken}`)
      .send(body);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('DEMO_READ_ONLY');
    const after = await Complaint.findOne({ complaintId: target!.complaintId }).lean();
    expect(after?.updatedAt.getTime()).toBe(target!.updatedAt.getTime());
  });

  it('a real admin sees and manages everything as before', async () => {
    const res = await api()
      .patch(`/api/complaints/${realComplaintId}/assign`)
      .set('Authorization', `Bearer ${realAdmin.token}`)
      .send({ department: 'sanitation' });
    expect(res.status).toBe(200);
  });
});

describe('shared demo citizen', () => {
  it('sees its own seeded complaints', async () => {
    const res = await api()
      .get('/api/complaints/my/stats')
      .set('Authorization', `Bearer ${demoCitizenToken}`);
    expect(res.body.data.stats.total).toBe(
      DEMO_COMPLAINTS.filter((c) => c.owner === 'demo-citizen').length,
    );
  });

  it('cannot upload photos (rejected before the file is read)', async () => {
    const before = await testImagesWithPrefix('CIV-');
    const res = await api()
      .post('/api/complaints')
      .set('Authorization', `Bearer ${demoCitizenToken}`)
      .field('title', 'Photo from the demo account')
      .field('description', 'Trying to upload a photo through the shared demo account.')
      .field('category', 'pothole')
      .field('address', '12 Demo Road')
      .attach('image', TINY_PNG, { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('DEMO_UPLOADS_DISABLED');
    expect(await testImagesWithPrefix('CIV-')).toHaveLength(before.length);
  });

  it('files text-only complaints marked as synthetic', async () => {
    const res = await api()
      .post('/api/complaints')
      .set('Authorization', `Bearer ${demoCitizenToken}`)
      .send({
        title: 'Text-only demo complaint',
        description: 'Filed from the shared demo account during a walkthrough.',
        category: 'other',
        address: '3 Demo Lane',
      });
    expect(res.status).toBe(201);
    const doc = await Complaint.findOne({
      complaintId: res.body.data.complaint.complaintId,
    }).lean();
    expect(doc?.isDemo).toBe(true);
  });

  it(`stops at ${DEMO_CITIZEN_COMPLAINT_CAP} complaints of its own`, async () => {
    assertIsolated();
    const demoCitizen = await User.findOne({ email: accounts.citizenEmail }).lean();
    const own = await Complaint.countDocuments({
      citizen: demoCitizen!._id,
      submissionKey: { $not: /^demo-seed-/ },
    });
    const filler = Array.from({ length: DEMO_CITIZEN_COMPLAINT_CAP - own }, (_, i) => ({
      complaintId: `CIV-2025-${String(800000 + i)}`,
      citizen: demoCitizen!._id,
      title: `Filler demo complaint ${i}`,
      description: 'Inserted directly to reach the demo cap quickly.',
      category: 'other',
      address: 'Demo Lane',
      status: 'pending',
      assignedDepartment: null,
      statusHistory: [],
      isDemo: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    await Complaint.collection.insertMany(filler);
    const res = await api()
      .post('/api/complaints')
      .set('Authorization', `Bearer ${demoCitizenToken}`)
      .send({
        title: 'One complaint too many',
        description: 'This should be refused because the demo cap is reached.',
        category: 'other',
        address: '4 Demo Lane',
      });
    expect(res.status).toBe(429);
    expect(res.body.error.message).toMatch(/demo account has reached its complaint limit/);
  });
});

describe('registration', () => {
  it('can never create a demo account', async () => {
    const res = await api().post('/api/auth/register').send({
      name: 'Sneaky Demo',
      email: 'sneaky@example.test',
      password: PASSWORD,
      isDemo: true,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.isDemo).toBe(false);
    expect((await User.findOne({ email: 'sneaky@example.test' }).lean())?.isDemo).toBe(false);
  });
});
