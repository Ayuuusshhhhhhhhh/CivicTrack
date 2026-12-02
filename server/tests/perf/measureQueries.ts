/**
 * Query performance measurement on a seeded dataset (isolated test data only).
 *
 *   npx tsx tests/perf/measureQueries.ts [outFile.json] [--reseed]
 *
 * 1. Seeds a deterministic dataset into civictrack_smoke (20,000 complaints,
 *    400 citizens, 12 months) unless it is already there.
 * 2. Brings the database indexes in line with the Complaint schema
 *    (syncIndexes), so "before" and "after" runs measure the indexes the
 *    code declares.
 * 3. For each query the API actually runs, records the winning plan,
 *    keys/documents examined and server execution time (explain), plus the
 *    median wall-clock time of the real service call and its JSON size.
 *
 * Wall-clock times include the network round trip to Atlas, so compare the
 * explain numbers first; they don't depend on network conditions.
 */
import '../support/testEnv.js';
import { writeFileSync } from 'node:fs';
import type { PipelineStage, Types } from 'mongoose';
import { User } from '../../src/models/User.js';
import { Complaint } from '../../src/models/Complaint.js';
import * as complaintService from '../../src/services/complaint.service.js';
import * as adminService from '../../src/services/admin.service.js';
import {
  COMPLAINT_CATEGORIES,
  DEPARTMENTS,
  type ComplaintStatus,
} from '../../src/constants/complaints.js';
import {
  assertIsolated,
  connectTestDatabase,
  disconnectTestDatabase,
  wipeTestData,
} from '../support/isolation.js';

const N = 20_000;
const CITIZENS = 400;
const SEED_TAG = 'perf-seed-v1';
const outFile = process.argv.slice(2).find((a) => !a.startsWith('--'));
const reseed = process.argv.includes('--reseed');

/** Small deterministic PRNG (mulberry32) so every run seeds identical data. */
function prng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Seed (or resume seeding) the dataset. Generation is deterministic, so an
 * interrupted run continues where it stopped: documents are inserted in
 * order and the already-stored count says how many to skip.
 */
async function seed(alreadyStored: number) {
  assertIsolated();
  const rand = prng(42);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  let admin = await User.findOne({ email: 'perf-admin@example.test' }).lean();
  let citizens = await User.find({ email: /^perf-\d+@example\.test$/ })
    .select('_id email')
    .lean();
  if (alreadyStored === 0 || !admin || citizens.length !== CITIZENS) {
    await wipeTestData();
    alreadyStored = 0;
    admin = (
      await User.create({
        name: 'Perf Admin',
        email: 'perf-admin@example.test',
        password: 'Perf-pass-123',
        role: 'admin',
      })
    ).toObject();
    // insertMany skips the bcrypt hook; these users never log in.
    citizens = await User.insertMany(
      Array.from({ length: CITIZENS }, (_, i) => ({
        name: `Perf Citizen ${i}`,
        email: `perf-${i}@example.test`,
        password: 'not-a-login-account',
        role: 'citizen',
      })),
    );
  }
  const order = (email: string) => Number(email.match(/\d+/)![0]);
  citizens.sort((a, b) => order(a.email) - order(b.email));
  const words = ['temple', 'market', 'school', 'park', 'bridge', 'station', 'hospital', 'lake'];
  const end = Date.UTC(2026, 11, 1);
  const span = 365 * 24 * 3600 * 1000;
  const docs = [];
  for (let i = 0; i < N; i++) {
    const createdAt = new Date(end - Math.floor(rand() * span));
    const roll = rand();
    const status: ComplaintStatus =
      roll < 0.3 ? 'pending' : roll < 0.55 ? 'in_progress' : roll < 0.9 ? 'resolved' : 'rejected';
    const citizen = citizens[Math.floor(rand() * CITIZENS)]!._id as Types.ObjectId;
    const department = status === 'pending' && rand() < 0.7 ? null : pick(DEPARTMENTS);
    const history = [
      {
        fromStatus: null,
        toStatus: 'pending',
        changedBy: citizen,
        changedByRole: 'citizen',
        changedAt: createdAt,
      },
    ];
    let t = createdAt.getTime();
    const step = () => (t += Math.floor(rand() * 5 * 24 * 3600 * 1000) + 3600 * 1000);
    if (status !== 'pending') {
      const first = status === 'rejected' && rand() < 0.5 ? 'rejected' : 'in_progress';
      history.push({
        fromStatus: 'pending',
        toStatus: first,
        changedBy: admin._id,
        changedByRole: 'admin',
        changedAt: new Date(step()),
      } as never);
      if (first === 'in_progress' && status !== 'in_progress') {
        history.push({
          fromStatus: 'in_progress',
          toStatus: status,
          changedBy: admin._id,
          changedByRole: 'admin',
          changedAt: new Date(step()),
        } as never);
      }
    }
    const year = createdAt.getUTCFullYear();
    docs.push({
      complaintId: `CIV-${year}-${String(i + 1).padStart(6, '0')}`,
      citizen,
      title: `${pick(['Broken', 'Blocked', 'Leaking', 'Dark', 'Overflowing'])} ${pick(words)} issue ${i}`,
      description:
        'Seeded for performance measurement. The issue has been present for several days and affects residents nearby.',
      category: pick(COMPLAINT_CATEGORIES),
      address: `${(i % 300) + 1} ${pick(words)} road, Ward ${(i % 40) + 1}`,
      locationDetails: SEED_TAG,
      status,
      assignedDepartment: department,
      ...(department && { assignedBy: admin._id, assignedAt: new Date(step()) }),
      ...(status !== 'pending' && {
        adminRemarks: 'Seeded remark from the municipal team.',
        remarksUpdatedBy: admin._id,
        remarksUpdatedAt: new Date(t),
      }),
      statusHistory: history,
      createdAt,
      updatedAt: new Date(t),
    });
  }
  // The raw driver keeps our createdAt/updatedAt instead of "now".
  const BATCH = 1000;
  for (let i = alreadyStored; i < docs.length; i += BATCH) {
    assertIsolated();
    await Complaint.collection.insertMany(docs.slice(i, i + BATCH), { ordered: true });
    console.log(`[perf] seeded ${Math.min(i + BATCH, docs.length)}/${docs.length}`);
  }
  console.log(`[perf] seeded ${N} complaints for ${CITIZENS} citizens`);
}

/* ------------------------------ explain parsing ----------------------------- */

interface PlanSummary {
  stages: string[];
  indexes: string[];
  keysExamined: number;
  docsExamined: number;
  executionMs: number;
}

function summarise(explain: unknown): PlanSummary {
  const stages = new Set<string>();
  const indexes = new Set<string>();
  let keys = 0;
  let docs = 0;
  let ms = 0;
  const walk = (node: unknown, inPlan: boolean) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach((n) => walk(n, inPlan));
    const obj = node as Record<string, unknown>;
    if (inPlan && typeof obj.stage === 'string') stages.add(obj.stage);
    if (inPlan && typeof obj.indexName === 'string') indexes.add(obj.indexName);
    if (obj.executionStats && typeof obj.executionStats === 'object') {
      const es = obj.executionStats as Record<string, number>;
      keys += es.totalKeysExamined ?? 0;
      docs += es.totalDocsExamined ?? 0;
      ms += es.executionTimeMillis ?? 0;
    }
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'rejectedPlans' || k === 'allPlansExecution') continue;
      walk(v, inPlan || k === 'winningPlan' || k === 'queryPlan');
    }
  };
  walk(explain, false);
  // Aggregations that start with $group/$facet report a pipeline stage list.
  const pipeline = (explain as { stages?: Record<string, unknown>[] }).stages;
  if (Array.isArray(pipeline)) {
    for (const s of pipeline) {
      const name = Object.keys(s)[0];
      if (name && name !== '$cursor') stages.add(name);
    }
  }
  return {
    stages: [...stages],
    indexes: [...indexes],
    keysExamined: keys,
    docsExamined: docs,
    executionMs: ms,
  };
}

async function timed<T>(fn: () => Promise<T>, runs = 5): Promise<{ medianMs: number; value: T }> {
  let value!: T;
  const times: number[] = [];
  await fn(); // warm-up (connection pool, plan cache)
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    value = await fn();
    times.push(performance.now() - t);
  }
  times.sort((a, b) => a - b);
  return { medianMs: Math.round(times[Math.floor(runs / 2)]! * 10) / 10, value };
}

/* --------------------------------- queries --------------------------------- */

type Filter = Record<string, unknown>;
const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v));

async function findPlan(filter: Filter, sort: Record<string, 1 | -1>, limit: number) {
  return summarise(await Complaint.find(filter).sort(sort).limit(limit).explain('executionStats'));
}

async function countPlan(filter: Filter) {
  // countDocuments() runs this aggregation under the hood.
  return summarise(
    await Complaint.aggregate([{ $match: filter }, { $group: { _id: 1, n: { $sum: 1 } } }]).explain(
      'executionStats',
    ),
  );
}

async function aggregatePlan(pipeline: PipelineStage[]) {
  return summarise(await Complaint.aggregate(pipeline).explain('executionStats'));
}

async function main() {
  await connectTestDatabase();
  const seeded = await Complaint.countDocuments({ locationDetails: SEED_TAG });
  const total = await Complaint.countDocuments();
  // Resume only if the collection holds nothing but our seeded prefix.
  const resumable = !reseed && seeded === total && seeded % 1000 === 0;
  if (seeded !== N || total !== N || reseed) await seed(resumable ? seeded : 0);
  else console.log(`[perf] reusing existing dataset (${seeded} complaints)`);

  assertIsolated();
  const t0 = performance.now();
  await Complaint.syncIndexes();
  console.log(`[perf] indexes synced in ${Math.round(performance.now() - t0)} ms`);
  const indexList = (await Complaint.collection.indexes()).map((i) => i.name);

  // A citizen near the median complaint count.
  const [citizenRow] = await Complaint.aggregate<{ _id: Types.ObjectId; n: number }>([
    { $group: { _id: '$citizen', n: { $sum: 1 } } },
    { $sort: { n: 1, _id: 1 } },
    { $skip: CITIZENS / 2 },
    { $limit: 1 },
  ]);
  const citizenId = citizenRow!._id;
  const citizenIdStr = citizenId.toString();

  const d30 = new Date(Date.UTC(2026, 9, 31));
  const dEnd = new Date(Date.UTC(2026, 10, 30, 23, 59, 59, 999));
  const listDefaults = { page: 1, sortBy: 'createdAt' as const, order: 'desc' as const };

  const cases: {
    name: string;
    plan: () => Promise<PlanSummary>;
    countPlan?: () => Promise<PlanSummary>;
    run: () => Promise<unknown>;
  }[] = [
    {
      name: 'admin list: all, newest (page 1 of 15)',
      plan: () => findPlan({}, { createdAt: -1, _id: -1 }, 15),
      countPlan: () => countPlan({}),
      run: () => complaintService.listAllComplaints({ ...listDefaults, limit: 15 }),
    },
    {
      name: 'admin overview: pending, oldest first (5)',
      plan: () => findPlan({ status: 'pending' }, { createdAt: 1, _id: 1 }, 5),
      countPlan: () => countPlan({ status: 'pending' }),
      run: () =>
        complaintService.listAllComplaints({
          ...listDefaults,
          limit: 5,
          status: 'pending',
          order: 'asc',
        }),
    },
    {
      name: 'admin overview: recently updated (5)',
      plan: () => findPlan({}, { updatedAt: -1, _id: -1 }, 5),
      run: () =>
        complaintService.listAllComplaints({ ...listDefaults, limit: 5, sortBy: 'updatedAt' }),
    },
    {
      name: 'admin list: category=drainage, newest',
      plan: () => findPlan({ category: 'drainage' }, { createdAt: -1, _id: -1 }, 15),
      countPlan: () => countPlan({ category: 'drainage' }),
      run: () =>
        complaintService.listAllComplaints({ ...listDefaults, limit: 15, category: 'drainage' }),
    },
    {
      name: 'admin list: department=sanitation, newest',
      plan: () => findPlan({ assignedDepartment: 'sanitation' }, { createdAt: -1, _id: -1 }, 15),
      countPlan: () => countPlan({ assignedDepartment: 'sanitation' }),
      run: () =>
        complaintService.listAllComplaints({
          ...listDefaults,
          limit: 15,
          department: 'sanitation',
        }),
    },
    {
      name: 'admin list: status=in_progress + department=sanitation',
      plan: () =>
        findPlan(
          { status: 'in_progress', assignedDepartment: 'sanitation' },
          { createdAt: -1, _id: -1 },
          15,
        ),
      run: () =>
        complaintService.listAllComplaints({
          ...listDefaults,
          limit: 15,
          status: 'in_progress',
          department: 'sanitation',
        }),
    },
    {
      name: 'admin list: last 30 days, newest',
      plan: () =>
        findPlan({ createdAt: { $gte: d30, $lte: dEnd } }, { createdAt: -1, _id: -1 }, 15),
      run: () =>
        complaintService.listAllComplaints({ ...listDefaults, limit: 15, from: d30, to: dEnd }),
    },
    {
      name: 'admin list: search "temple"',
      plan: () =>
        findPlan(
          {
            $or: [{ complaintId: /temple/i }, { title: /temple/i }, { address: /temple/i }],
          },
          { createdAt: -1, _id: -1 },
          15,
        ),
      run: () =>
        complaintService.listAllComplaints({ ...listDefaults, limit: 15, search: 'temple' }),
    },
    {
      name: 'admin list: search by ID "CIV-2026-000123"',
      // Phase 7: a complete ID is an exact lookup (Phase 6 ran a regex $or).
      plan: () => findPlan({ complaintId: 'CIV-2026-000123' }, { createdAt: -1, _id: -1 }, 15),
      run: () =>
        complaintService.listAllComplaints({
          ...listDefaults,
          limit: 15,
          search: 'CIV-2026-000123',
        }),
    },
    {
      name: 'citizen list: newest (10)',
      plan: () => findPlan({ citizen: citizenId }, { createdAt: -1, _id: -1 }, 10),
      run: () => complaintService.listMyComplaints(citizenIdStr, { ...listDefaults, limit: 10 }),
    },
    {
      name: 'citizen list: recently updated (10)',
      plan: () => findPlan({ citizen: citizenId }, { updatedAt: -1, _id: -1 }, 10),
      run: () =>
        complaintService.listMyComplaints(citizenIdStr, {
          ...listDefaults,
          limit: 10,
          sortBy: 'updatedAt',
        }),
    },
    {
      name: 'citizen overview counts (4 list requests, limit 1)',
      plan: () => countPlan({ citizen: citizenId, status: 'pending' }),
      run: () =>
        Promise.all(
          [undefined, 'pending', 'in_progress', 'resolved'].map((status) =>
            complaintService.listMyComplaints(citizenIdStr, {
              ...listDefaults,
              limit: 1,
              ...(status && { status: status as ComplaintStatus }),
            }),
          ),
        ),
    },
    {
      name: 'admin stats',
      plan: () =>
        aggregatePlan([
          {
            $facet: {
              byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
            },
          },
        ]),
      run: () => adminService.getStats(),
    },
    {
      name: 'admin analytics: 30 days',
      plan: () => aggregatePlan([{ $match: { createdAt: { $gte: d30, $lt: dEnd } } }]),
      run: () => adminService.getAnalytics({ from: '2026-11-01', to: '2026-11-30', tz: 'UTC' }),
    },
    {
      name: 'admin analytics: 12 months',
      plan: () =>
        aggregatePlan([
          {
            $match: {
              createdAt: { $gte: new Date(Date.UTC(2025, 11, 1)), $lt: dEnd },
            },
          },
        ]),
      run: () => adminService.getAnalytics({ from: '2025-12-01', to: '2026-11-30', tz: 'UTC' }),
    },
  ];

  // Optional extra cases that exist only after Phase 7 changes.
  const extra = (
    complaintService as unknown as {
      getMyComplaintStats?: (id: string) => Promise<unknown>;
    }
  ).getMyComplaintStats;
  if (extra) {
    cases.push({
      name: 'citizen overview stats (1 aggregation)',
      plan: () =>
        aggregatePlan([
          { $match: { citizen: citizenId } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
      run: () => extra(citizenIdStr),
    });
  }

  const results = [];
  for (const c of cases) {
    const plan = await c.plan();
    const count = c.countPlan ? await c.countPlan() : undefined;
    const { medianMs, value } = await timed(c.run);
    const row = {
      name: c.name,
      plan,
      ...(count && { count }),
      medianMs,
      responseBytes: bytes(value),
    };
    results.push(row);
    console.log(
      `${c.name.padEnd(56)} ${plan.stages.join('>').padEnd(34)} keys=${String(plan.keysExamined).padStart(6)} docs=${String(plan.docsExamined).padStart(6)} exec=${String(plan.executionMs).padStart(4)}ms` +
        (count ? ` | count docs=${count.docsExamined} keys=${count.keysExamined}` : '') +
        ` | wall=${medianMs}ms bytes=${bytes(value)}`,
    );
  }

  const report = {
    measuredAt: new Date().toISOString(),
    complaints: N,
    indexes: indexList,
    results,
  };
  if (outFile) {
    writeFileSync(outFile, JSON.stringify(report, null, 2));
    console.log(`[perf] wrote ${outFile}`);
  }
  console.log(`[perf] indexes: ${indexList.join(', ')}`);
}

main()
  .catch((err: unknown) => {
    console.error('[perf] failed:', err instanceof Error ? (err.stack ?? err.message) : err);
    process.exitCode = 1;
  })
  .finally(() => disconnectTestDatabase().catch(() => undefined));
