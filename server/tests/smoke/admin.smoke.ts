/**
 * Phase 6 admin API smoke test (stats + analytics), isolated data only.
 *
 *   npm run test:smoke:admin -w server
 *
 * Starts its own API server on the `civictrack_smoke` database, inserts
 * complaints with hand-picked timestamps (so time-zone and DST bucketing
 * can be checked against known answers), and wipes the database at the
 * start and end. The real `civictrack` database is never touched.
 */
import type { Types } from 'mongoose';
import * as h from './helpers.js';

await import('../support/testEnv.js');
const isolation = await import('../support/isolation.js');

const { default: mongoose } = await import('mongoose');
const { disconnectDatabase } = await import('../../src/config/db.js');
const { User } = await import('../../src/models/User.js');
const { Complaint } = await import('../../src/models/Complaint.js');
const { check, section } = h;

const SMOKE_DB = 'civictrack_smoke';
const PASSWORD = 'Sm0ke-test-pass';
let base = '';
let server: h.ChildServer | undefined;

const call = (path: string, token?: string) => h.request(base, 'GET', path, { token });
type Analytics = {
  range: { from: string; to: string; tz: string; bucket: string; startUtc: string; endUtc: string };
  totals: { submitted: number };
  byStatus: Record<string, number>;
  byCategory: {
    category: string;
    total: number;
    open: number;
    resolved: number;
    rejected: number;
  }[];
  byDepartment: {
    department: string;
    total: number;
    open: number;
    resolved: number;
    rejected: number;
  }[];
  trend: { date: string; count: number }[];
  resolution: { count: number; averageHours: number | null; medianHours: number | null };
};
const analytics = async (q: string, token: string) => {
  const res = await call(`/admin/analytics${q}`, token);
  return { res, a: res.body.data?.analytics as Analytics | undefined };
};

const WIPE_IMAGES = false; // this suite uploads no images
async function wipe() {
  // Re-verifies the config and the live connection before deleting anything.
  await isolation.wipeTestData({ cloudinary: WIPE_IMAGES });
}

let seq = 900000;
/** Insert a complaint with exact timestamps (bypasses Mongoose's automatic createdAt). */
async function insert(opts: {
  createdAt: string;
  status?: 'pending' | 'in_progress' | 'resolved' | 'rejected';
  category?: string;
  department?: string | null;
  resolvedAfterHours?: number;
  citizen: Types.ObjectId;
  admin: Types.ObjectId;
}) {
  const created = new Date(opts.createdAt);
  const status = opts.status ?? 'pending';
  const history: Record<string, unknown>[] = [
    {
      fromStatus: null,
      toStatus: 'pending',
      changedBy: opts.citizen,
      changedByRole: 'citizen',
      changedAt: created,
    },
  ];
  if (status !== 'pending') {
    const progressAt = new Date(created.getTime() + 60_000);
    if (status === 'rejected') {
      history.push({
        fromStatus: 'pending',
        toStatus: 'rejected',
        changedBy: opts.admin,
        changedByRole: 'admin',
        remarks: 'dup',
        changedAt: progressAt,
      });
    } else {
      history.push({
        fromStatus: 'pending',
        toStatus: 'in_progress',
        changedBy: opts.admin,
        changedByRole: 'admin',
        changedAt: progressAt,
      });
      if (status === 'resolved') {
        const resolvedAt = new Date(created.getTime() + (opts.resolvedAfterHours ?? 1) * 3_600_000);
        history.push({
          fromStatus: 'in_progress',
          toStatus: 'resolved',
          changedBy: opts.admin,
          changedByRole: 'admin',
          changedAt: resolvedAt,
        });
      }
    }
  }
  await Complaint.collection.insertOne({
    complaintId: `CIV-2026-${String(seq++)}`,
    citizen: opts.citizen,
    title: 'Analytics fixture complaint',
    description: 'Inserted by the admin smoke test with a fixed timestamp.',
    category: opts.category ?? 'pothole',
    address: '1 Fixture Lane',
    status,
    assignedDepartment: opts.department ?? null,
    statusHistory: history,
    createdAt: created,
    updatedAt: created,
  });
}

async function main() {
  await isolation.connectTestDatabase();
  await wipe();
  await Promise.all([User.init(), Complaint.init()]);

  server = await h.startServer(5081, {
    MONGODB_DB_NAME: SMOKE_DB,
    CLOUDINARY_FOLDER: 'civictrack-smoke',
  });
  base = server.base;

  const adminUser = await User.create({
    name: 'Smoke Admin',
    email: 'admin@example.test',
    password: PASSWORD,
    role: 'admin',
  });
  const citizenReg = await h.request(base, 'POST', '/auth/register', {
    json: { name: 'Smoke Citizen', email: 'citizen@example.test', password: PASSWORD },
  });
  const citizenToken = citizenReg.body.data!.token as string;
  const citizenId = new mongoose.Types.ObjectId(
    String((citizenReg.body.data!.user as { id: string }).id),
  );
  const adminToken = (
    await h.request(base, 'POST', '/auth/login', {
      json: { email: 'admin@example.test', password: PASSWORD },
    })
  ).body.data!.token as string;

  /* ------------------------------------------------------------------ */
  section('Role regression (citizen + admin only)');
  const officer = await User.create({
    name: 'Nope',
    email: 'officer@example.test',
    password: PASSWORD,
    role: 'officer' as never,
  }).then(
    () => 'created',
    (err: Error) => err.name,
  );
  check('User model rejects role "officer"', officer === 'ValidationError', officer);
  const sneaky = await h.request(base, 'POST', '/auth/register', {
    json: {
      name: 'Officer Wannabe',
      email: 'wannabe@example.test',
      password: PASSWORD,
      role: 'officer',
    },
  });
  check(
    'registering with role "officer" still creates a citizen',
    sneaky.status === 201 && (sneaky.body.data?.user as { role: string }).role === 'citizen',
  );
  check(
    'no officer users exist',
    (await User.countDocuments({ role: { $nin: ['citizen', 'admin'] } })) === 0,
  );

  /* ------------------------------------------------------------------ */
  section('Authorization');
  check('GET /admin/stats without token -> 401', (await call('/admin/stats')).status === 401);
  check(
    'GET /admin/stats as citizen -> 403',
    (await call('/admin/stats', citizenToken)).status === 403,
  );
  check(
    'GET /admin/analytics as citizen -> 403',
    (await call('/admin/analytics', citizenToken)).status === 403,
  );
  check(
    'GET /complaints (admin list) as citizen -> 403 (unchanged)',
    (await h.request(base, 'GET', '/complaints', { token: citizenToken })).status === 403,
  );

  section('Empty database');
  const empty = await call('/admin/stats', adminToken);
  check(
    'stats with no complaints: total 0, resolutionRate null (N/A)',
    empty.status === 200 &&
      (empty.body.data?.stats as { total: number; resolutionRate: unknown }).total === 0 &&
      (empty.body.data?.stats as { resolutionRate: unknown }).resolutionRate === null,
    empty.body.data,
  );
  const emptyA = await analytics('', adminToken);
  check(
    'analytics with no data: resolution times null (N/A), trend all zero',
    emptyA.a?.resolution.averageHours === null &&
      emptyA.a.resolution.medianHours === null &&
      emptyA.a.trend.every((t) => t.count === 0),
  );
  check(
    'default range is the last 30 days (inclusive) in UTC',
    emptyA.a?.range.tz === 'UTC' && emptyA.a.trend.length === 30 && emptyA.a.range.bucket === 'day',
    emptyA.a?.range,
  );

  /* ------------------------------------------------------------------ */
  section('Seed fixtures with known timestamps');
  const c = { citizen: citizenId, admin: adminUser._id };
  // March 2026 block
  await insert({ ...c, createdAt: '2026-03-02T10:00:00Z', status: 'pending', category: 'garbage' });
  await insert({
    ...c,
    createdAt: '2026-03-03T10:00:00Z',
    status: 'in_progress',
    category: 'garbage',
    department: 'sanitation',
  });
  await insert({
    ...c,
    createdAt: '2026-03-04T10:00:00Z',
    status: 'resolved',
    category: 'pothole',
    department: 'roads_infrastructure',
    resolvedAfterHours: 10,
  });
  await insert({
    ...c,
    createdAt: '2026-03-05T10:00:00Z',
    status: 'resolved',
    category: 'pothole',
    department: 'roads_infrastructure',
    resolvedAfterHours: 20,
  });
  await insert({
    ...c,
    createdAt: '2026-03-06T10:00:00Z',
    status: 'resolved',
    category: 'streetlight',
    department: 'electrical',
    resolvedAfterHours: 60,
  });
  await insert({ ...c, createdAt: '2026-03-06T12:00:00Z', status: 'rejected', category: 'other' });
  await insert({
    ...c,
    createdAt: '2026-03-06T13:00:00Z',
    status: 'rejected',
    category: 'other',
    department: 'general_administration',
  });
  // Time-zone boundary: 19:00 UTC on 10 March = 00:30 on 11 March in Asia/Kolkata (UTC+5:30)
  await insert({
    ...c,
    createdAt: '2026-03-10T19:00:00Z',
    status: 'pending',
    category: 'drainage',
  });
  // DST boundary: US DST starts 8 March 2026. 04:30 UTC on 8 March = 23:30 EST on 7 March.
  await insert({
    ...c,
    createdAt: '2026-03-08T04:30:00Z',
    status: 'pending',
    category: 'water_leakage',
  });
  // One outside the March block
  await insert({
    ...c,
    createdAt: '2026-01-15T08:00:00Z',
    status: 'pending',
    category: 'road_damage',
  });

  /* ------------------------------------------------------------------ */
  section('GET /admin/stats (all time)');
  const stats = (await call('/admin/stats', adminToken)).body.data!.stats as {
    total: number;
    byStatus: Record<string, number>;
    open: number;
    unassignedOpen: number;
    resolutionRate: number | null;
  };
  const dbCount = (f: object) => Complaint.countDocuments(f);
  check(
    'total matches countDocuments',
    stats.total === (await dbCount({})) && stats.total === 10,
    stats.total,
  );
  check(
    'per-status counts match countDocuments',
    (
      await Promise.all(
        ['pending', 'in_progress', 'resolved', 'rejected'].map(
          async (s) => stats.byStatus[s] === (await dbCount({ status: s })),
        ),
      )
    ).every(Boolean),
    stats.byStatus,
  );
  check(
    'open = pending + in_progress (rejected is NOT open)',
    stats.open === 5 && stats.open === stats.byStatus.pending! + stats.byStatus.in_progress!,
    stats,
  );
  check(
    'unassignedOpen counts open complaints with no department',
    stats.unassignedOpen ===
      (await dbCount({ status: { $in: ['pending', 'in_progress'] }, assignedDepartment: null })) &&
      stats.unassignedOpen === 4,
    stats.unassignedOpen,
  );
  check(
    'resolutionRate = resolved / total = 3/10',
    stats.resolutionRate === 0.3,
    stats.resolutionRate,
  );

  section('GET /admin/analytics (March block, UTC)');
  const { a: march } = await analytics('?from=2026-03-01&to=2026-03-31&tz=UTC', adminToken);
  check('submitted = 9 in March', march?.totals.submitted === 9, march?.totals);
  check(
    'range echoes exactly what was computed',
    march?.range.from === '2026-03-01' &&
      march.range.to === '2026-03-31' &&
      march.range.startUtc === '2026-03-01T00:00:00.000Z' &&
      march.range.endUtc === '2026-04-01T00:00:00.000Z',
    march?.range,
  );
  check(
    'byStatus counts',
    JSON.stringify(march?.byStatus) ===
      JSON.stringify({ pending: 3, in_progress: 1, resolved: 3, rejected: 2 }),
    march?.byStatus,
  );
  check(
    'byCategory lists all 7 categories (zeros included), sums to submitted',
    march?.byCategory.length === 7 && march.byCategory.reduce((s, r) => s + r.total, 0) === 9,
  );
  const pothole = march?.byCategory.find((r) => r.category === 'pothole');
  check(
    'pothole: 2 total, 2 resolved, 0 open',
    pothole?.total === 2 && pothole.resolved === 2 && pothole.open === 0,
    pothole,
  );
  const other = march?.byCategory.find((r) => r.category === 'other');
  check(
    'other: 2 rejected, counted as closed not open',
    other?.rejected === 2 && other.open === 0,
    other,
  );
  check(
    'byDepartment: 6 departments + unassigned, sums to submitted',
    march?.byDepartment.length === 7 && march.byDepartment.reduce((s, r) => s + r.total, 0) === 9,
  );
  const unassigned = march?.byDepartment.find((r) => r.department === 'unassigned');
  check(
    'unassigned workload: 4 (3 open, 1 rejected)',
    unassigned?.total === 4 && unassigned.open === 3 && unassigned.rejected === 1,
    unassigned,
  );
  check(
    'trend: 31 daily buckets, sum = submitted',
    march?.trend.length === 31 &&
      march.trend.reduce((s, t) => s + t.count, 0) === 9 &&
      march.range.bucket === 'day',
  );
  check(
    'trend: 6 March has 3 submissions',
    march?.trend.find((t) => t.date === '2026-03-06')?.count === 3,
  );
  check(
    'resolution: 3 resolved, average 30h, median 20h',
    march?.resolution.count === 3 &&
      march.resolution.averageHours === 30 &&
      march.resolution.medianHours === 20,
    march?.resolution,
  );

  section('Time-zone awareness');
  const utc11 = (await analytics('?from=2026-03-11&to=2026-03-11&tz=UTC', adminToken)).a;
  const ist11 = (await analytics('?from=2026-03-11&to=2026-03-11&tz=Asia/Kolkata', adminToken)).a;
  const utc10 = (await analytics('?from=2026-03-10&to=2026-03-10&tz=UTC', adminToken)).a;
  check('19:00 UTC 10 Mar is NOT on 11 Mar in UTC', utc11?.totals.submitted === 0);
  check(
    '...but IS on 11 Mar in Asia/Kolkata (00:30 local)',
    ist11?.totals.submitted === 1 &&
      ist11.trend[0]?.date === '2026-03-11' &&
      ist11.trend[0].count === 1,
    ist11?.trend,
  );
  check('...and on 10 Mar in UTC', utc10?.totals.submitted === 1);
  check(
    'Kolkata range starts at 18:30 UTC the day before',
    ist11?.range.startUtc === '2026-03-10T18:30:00.000Z' &&
      ist11.range.endUtc === '2026-03-11T18:30:00.000Z',
    ist11?.range,
  );
  const ny = (await analytics('?from=2026-03-07&to=2026-03-08&tz=America/New_York', adminToken)).a;
  check(
    'DST: 04:30 UTC 8 Mar counts on 7 Mar in New York (23:30 EST)',
    ny?.trend.find((t) => t.date === '2026-03-07')?.count === 1 &&
      ny.trend.find((t) => t.date === '2026-03-08')?.count === 0,
    ny?.trend,
  );
  check(
    'DST: the two New York days span 47 hours (8 Mar has only 23)',
    ny
      ? (new Date(ny.range.endUtc).getTime() - new Date(ny.range.startUtc).getTime()) /
          3_600_000 ===
          47
      : false,
    ny?.range,
  );

  section('Weekly buckets for long ranges');
  const long = (await analytics('?from=2026-01-01&to=2026-04-30&tz=UTC', adminToken)).a;
  check('120-day range uses weekly buckets', long?.range.bucket === 'week');
  check(
    'every bucket key is a Monday',
    long?.trend.every((t) => new Date(`${t.date}T00:00:00Z`).getUTCDay() === 1) ?? false,
    long?.trend.map((t) => t.date),
  );
  check(
    'weekly buckets sum to all 10 complaints',
    long?.trend.reduce((s, t) => s + t.count, 0) === 10 && long.totals.submitted === 10,
  );
  check(
    'week of 2 Mar (UTC) holds the 7 complaints from 2–6 Mar + the one on 8 Mar',
    long?.trend.find((t) => t.date === '2026-03-02')?.count === 8,
    long?.trend,
  );

  section('Validation');
  const bad = async (q: string) => (await call(`/admin/analytics${q}`, adminToken)).status;
  check('invalid time zone -> 422', (await bad('?tz=Mars/Olympus')) === 422);
  check('from after to -> 422', (await bad('?from=2026-03-10&to=2026-03-01')) === 422);
  check('range over 366 days -> 422', (await bad('?from=2025-01-01&to=2026-03-01')) === 422);
  check('impossible date 2026-02-30 -> 422', (await bad('?from=2026-02-30&to=2026-03-01')) === 422);
  check('non-date string -> 422', (await bad('?from=yesterday')) === 422);
  check(
    'admin responses contain no complaint documents or hashes',
    !/\$2[aby]\$|"password"|"description"|"statusHistory"/.test(
      (await call('/admin/analytics?from=2026-03-01&to=2026-03-31', adminToken)).raw,
    ),
  );
}

main()
  .catch(h.recordCrash)
  .finally(async () => {
    try {
      await server?.stop();
      await wipe();
      await disconnectDatabase();
      console.log('\nCleanup: smoke DB dropped.');
    } catch (err) {
      h.recordCrash(err);
    }
    process.exit(h.summary());
  });
