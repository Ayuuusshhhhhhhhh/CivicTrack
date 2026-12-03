/**
 * Phase 3 complaint smoke test: real MongoDB Atlas + real Cloudinary.
 *
 *   npm run test:smoke:complaints -w server
 *
 * Self-contained, no running dev server needed. It starts three API
 * servers as child processes, all on the separate `civictrack_smoke`
 * database and the `civictrack-smoke` Cloudinary folder:
 *   A :5071  normal configuration (Cloudinary enabled)
 *   B :5072  Cloudinary variables empty  -> uploads disabled
 *   C :5073  wrong Cloudinary secret      -> uploads fail at Cloudinary
 * The smoke database and folder are wiped at start and end. The real
 * `civictrack` database and its ID counter are never touched.
 */
import * as h from './helpers.js';

// Must be set before any src/ module is imported (env.ts reads them once),
// which is why the src imports below are dynamic.
await import('../support/testEnv.js');
const isolation = await import('../support/isolation.js');

const { env } = await import('../../src/config/env.js');
const { disconnectDatabase } = await import('../../src/config/db.js');
const { getCloudinary } = await import('../../src/config/cloudinary.js');
const { User } = await import('../../src/models/User.js');
const { Complaint } = await import('../../src/models/Complaint.js');
const { Counter } = await import('../../src/models/Counter.js');
const { nextComplaintId } = await import('../../src/services/complaintId.service.js');
const { createComplaint } = await import('../../src/services/complaint.service.js');
const { check, section, TINY_PNG, imageBlob, publicIdPattern } = h;

const SMOKE_DB = 'civictrack_smoke';
const SMOKE_FOLDER = 'civictrack-smoke/';
const ID_RE = /^CIV-\d{4}-\d{6}$/;
const PASSWORD = 'Sm0ke-test-pass';
const servers: h.ChildServer[] = [];
const statusesSeen: number[] = [];

type Complaint = Record<string, unknown> & {
  complaintId: string;
  status: string;
  statusHistory: Record<string, unknown>[];
};

let A = ''; // base URL of server A
async function call(
  method: string,
  path: string,
  options: { json?: unknown; form?: FormData; token?: string; base?: string } = {},
) {
  const res = await h.request(options.base ?? A, method, path, options);
  statusesSeen.push(res.status);
  return res;
}
const complaintOf = (r: { body: h.ApiBody }) => r.body.data?.complaint as Complaint;
const listOf = (r: { body: h.ApiBody }) => (r.body.data?.complaints ?? []) as Complaint[];
const fieldsOf = (r: { body: h.ApiBody }) =>
  ((r.body.error?.details ?? []) as { field: string }[]).map((d) => d.field);

const valid = (overrides: Record<string, unknown> = {}) => ({
  title: 'Deep pothole near bus stop',
  description: 'A large pothole has formed in the left lane and is filling with water.',
  category: 'pothole',
  address: '12 MG Road, Sector 4, Bhubaneswar',
  ...overrides,
});

function form(
  fields: Record<string, string>,
  files: { field: string; blob: Blob; name: string }[] = [],
) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  for (const file of files) f.append(file.field, file.blob, file.name);
  return f;
}

async function cloudinaryResourceIds(): Promise<string[]> {
  const res = (await getCloudinary()!.api.resources({
    type: 'upload',
    prefix: SMOKE_FOLDER,
    max_results: 100,
  })) as { resources: { public_id: string }[] };
  return res.resources.map((r) => r.public_id);
}

const WIPE_IMAGES = true;
async function wipe() {
  // Re-verifies the config and the live connection before deleting anything.
  await isolation.wipeTestData({ cloudinary: WIPE_IMAGES });
}

async function register(name: string, tag: string) {
  const res = await call('POST', '/auth/register', {
    json: { name, email: `${tag}@example.test`, password: PASSWORD },
  });
  if (res.status !== 201) throw new Error(`register ${tag} failed: ${res.raw}`);
  return res.body.data!.token as string;
}

async function main() {
  if (!env.isCloudinaryConfigured) throw new Error('Cloudinary must be configured for this test');
  await isolation.connectTestDatabase();
  await wipe();
  // Indexes (including unique complaintId) must exist before concurrency tests.
  await Promise.all([User.init(), Complaint.init(), Counter.init()]);

  const [srvA, srvB, srvC] = await Promise.all([
    h.startServer(5071, { MONGODB_DB_NAME: SMOKE_DB, CLOUDINARY_FOLDER: 'civictrack-smoke' }),
    h.startServer(5072, {
      MONGODB_DB_NAME: SMOKE_DB,
      CLOUDINARY_CLOUD_NAME: '',
      CLOUDINARY_API_KEY: '',
      CLOUDINARY_API_SECRET: '',
    }),
    h.startServer(5073, {
      MONGODB_DB_NAME: SMOKE_DB,
      CLOUDINARY_FOLDER: 'civictrack-smoke',
      CLOUDINARY_API_SECRET: 'deliberately-wrong-secret-value',
    }),
  ]);
  servers.push(srvA, srvB, srvC);
  A = srvA.base;

  // Admin created directly in the smoke DB (there is no admin sign-up API).
  await User.create({
    name: 'Smoke Admin',
    email: 'admin@example.test',
    password: PASSWORD,
    role: 'admin',
  });
  const adminLogin = await call('POST', '/auth/login', {
    json: { email: 'admin@example.test', password: PASSWORD },
  });
  const admin = adminLogin.body.data!.token as string;
  const alice = await register('Alice Citizen', 'alice');
  const bob = await register('Bob Citizen', 'bob');
  const aliceUser = await User.findOne({ email: 'alice@example.test' }).lean();
  const bobUser = await User.findOne({ email: 'bob@example.test' }).lean();

  /* ------------------------------------------------------------------ */
  section('Health reports image upload status');
  const healthA = await call('GET', '/health');
  const healthB = await call('GET', '/health', { base: srvB.base });
  check(
    'server A: imageUploads enabled',
    healthA.body.data?.imageUploads === 'enabled',
    healthA.body,
  );
  check(
    'server B (no Cloudinary vars) starts, imageUploads disabled',
    healthB.status === 200 && healthB.body.data?.imageUploads === 'disabled',
    healthB.body,
  );

  /* ------------------------------------------------------------------ */
  section('Authentication and roles');
  check(
    'POST /complaints without token -> 401',
    (await call('POST', '/complaints', { json: valid() })).status === 401,
  );
  check(
    'admin cannot submit a complaint -> 403',
    (await call('POST', '/complaints', { json: valid(), token: admin })).status === 403,
  );
  check(
    'citizen GET /complaints (admin list) -> 403',
    (await call('GET', '/complaints', { token: alice })).status === 403,
  );
  check(
    'citizen GET /complaints/:id (admin detail) -> 403',
    (await call('GET', '/complaints/CIV-2026-000001', { token: alice })).status === 403,
  );
  check(
    'citizen PATCH status -> 403',
    (
      await call('PATCH', '/complaints/CIV-2026-000001/status', {
        json: { status: 'resolved' },
        token: alice,
      })
    ).status === 403,
  );
  check(
    'citizen PATCH assign -> 403',
    (
      await call('PATCH', '/complaints/CIV-2026-000001/assign', {
        json: { department: 'sanitation' },
        token: alice,
      })
    ).status === 403,
  );
  check(
    'citizen PATCH remarks -> 403',
    (
      await call('PATCH', '/complaints/CIV-2026-000001/remarks', {
        json: { remarks: 'x' },
        token: alice,
      })
    ).status === 403,
  );
  check(
    'admin GET /complaints/my -> 403',
    (await call('GET', '/complaints/my', { token: admin })).status === 403,
  );

  /* ------------------------------------------------------------------ */
  section('Create (JSON, no image)');
  const c1 = await call('POST', '/complaints', {
    json: valid({ locationDetails: 'Opposite the pharmacy' }),
    token: alice,
  });
  const k1 = complaintOf(c1);
  check('201 Created', c1.status === 201, c1.body);
  check('complaintId matches CIV-YYYY-NNNNNN', ID_RE.test(k1?.complaintId ?? ''), k1?.complaintId);
  check(
    'complaintId uses the current year',
    k1?.complaintId.startsWith(`CIV-${new Date().getUTCFullYear()}-`),
  );
  check('starts as pending', k1?.status === 'pending');
  check(
    'history has the submission entry (null -> pending, by citizen)',
    k1?.statusHistory.length === 1 &&
      k1.statusHistory[0]?.fromStatus === null &&
      k1.statusHistory[0]?.toStatus === 'pending' &&
      k1.statusHistory[0]?.changedByRole === 'citizen',
    k1?.statusHistory,
  );
  check('locationDetails stored', k1?.locationDetails === 'Opposite the pharmacy');
  const hiddenKeys = [
    'citizen',
    'imagePublicId',
    '_id',
    'id',
    'changedBy',
    'assignedBy',
    'remarksUpdatedBy',
    '__v',
  ];
  const leakedKeys = [k1, ...k1.statusHistory]
    .flatMap((o) => Object.keys(o))
    .filter((key) => hiddenKeys.includes(key));
  check(
    'citizen view hides internal keys (citizen, imagePublicId, _id, changedBy, ...)',
    leakedKeys.length === 0,
    leakedKeys,
  );
  const k1Db = await Complaint.findOne({ complaintId: k1.complaintId }).lean();
  check(
    'DB: citizen reference is the authenticated user',
    k1Db?.citizen.toString() === aliceUser!._id.toString(),
  );

  section('Mass assignment is ignored');
  const sneaky = await call('POST', '/complaints', {
    token: alice,
    json: valid({
      category: 'garbage',
      title: 'Overflowing garbage bin',
      status: 'resolved',
      citizen: bobUser!._id.toString(),
      complaintId: 'CIV-1999-000001',
      assignedDepartment: 'sanitation',
      adminRemarks: 'self-approved',
      imageUrl: 'https://evil.example/x.png',
      statusHistory: [],
    }),
  });
  const ks = complaintOf(sneaky);
  const ksDb = await Complaint.findOne({ complaintId: ks?.complaintId }).lean();
  check(
    '201 with server-generated complaintId',
    sneaky.status === 201 && ks.complaintId !== 'CIV-1999-000001' && ID_RE.test(ks.complaintId),
    ks?.complaintId,
  );
  check('status stays pending', ks?.status === 'pending');
  check(
    'citizen is the token user, not the body value',
    ksDb?.citizen.toString() === aliceUser!._id.toString(),
  );
  check(
    'department, remarks, imageUrl not set',
    ks?.assignedDepartment === null && ks.adminRemarks === null && ks.imageUrl === null,
    ks,
  );
  check('history not overwritten', ks?.statusHistory.length === 1);

  section('Validation');
  const empty = await call('POST', '/complaints', { json: {}, token: alice });
  check(
    'empty body -> 422 VALIDATION_ERROR',
    empty.status === 422 && empty.body.error?.code === 'VALIDATION_ERROR',
    empty.body,
  );
  check(
    '422 lists title, description, category, address',
    ['body.title', 'body.description', 'body.category', 'body.address'].every((f) =>
      fieldsOf(empty).includes(f),
    ),
    fieldsOf(empty),
  );
  check(
    'invalid category -> 422',
    (await call('POST', '/complaints', { json: valid({ category: 'aliens' }), token: alice }))
      .status === 422,
  );
  check(
    'short description -> 422',
    (await call('POST', '/complaints', { json: valid({ description: 'too short' }), token: alice }))
      .status === 422,
  );
  check(
    'title over 120 chars -> 422',
    (await call('POST', '/complaints', { json: valid({ title: 'x'.repeat(121) }), token: alice }))
      .status === 422,
  );
  check(
    'whitespace-only address -> 422',
    (await call('POST', '/complaints', { json: valid({ address: '     ' }), token: alice }))
      .status === 422,
  );
  check(
    'non-string title (object) -> 422',
    (await call('POST', '/complaints', { json: valid({ title: { $gt: '' } }), token: alice }))
      .status === 422,
  );

  /* ------------------------------------------------------------------ */
  section('Create with image (real Cloudinary upload)');
  const withImg = await call('POST', '/complaints', {
    token: alice,
    form: form(
      valid({ category: 'streetlight', title: 'Streetlight not working' }) as Record<
        string,
        string
      >,
      [{ field: 'image', blob: imageBlob(TINY_PNG, 'image/png'), name: 'light.png' }],
    ),
  });
  const ki = complaintOf(withImg);
  check('multipart with image -> 201', withImg.status === 201, withImg.body);
  check(
    'imageUrl is https://res.cloudinary.com/...',
    typeof ki?.imageUrl === 'string' &&
      (ki.imageUrl as string).startsWith('https://res.cloudinary.com/'),
    ki?.imageUrl,
  );
  check('imageUrl contains the complaint ID', String(ki?.imageUrl).includes(ki?.complaintId));
  const kiDb = await Complaint.findOne({ complaintId: ki?.complaintId }).lean();
  check(
    'DB: imagePublicId = civictrack-smoke/complaints/<complaintId>-<16 random chars>',
    publicIdPattern(String(ki?.complaintId)).test(String(kiDb?.imagePublicId)),
    kiDb?.imagePublicId,
  );
  const imgFetch = await fetch(String(ki?.imageUrl));
  check('uploaded image is publicly downloadable', imgFetch.status === 200);
  // The sequential complaint ID alone must not lead to the photo.
  const guessed = String(ki?.imageUrl).replace(
    /\/(CIV-\d{4}-\d{6})-[A-Za-z0-9_-]{16}(\.\w+)$/,
    '/$1$2',
  );
  check(
    'photo URL cannot be guessed from the complaint ID (404 without the random part)',
    guessed !== String(ki?.imageUrl) && (await fetch(guessed)).status === 404,
    guessed.replace(env.CLOUDINARY_CLOUD_NAME ?? '', '<cloud>'),
  );

  const noImgForm = await call('POST', '/complaints', {
    token: alice,
    form: form(
      valid({ category: 'drainage', title: 'Blocked drain on lane 3' }) as Record<string, string>,
    ),
  });
  check(
    'multipart without image -> 201, imageUrl null',
    noImgForm.status === 201 && complaintOf(noImgForm).imageUrl === null,
    noImgForm.body,
  );

  section('Upload rejection');
  const asText = await call('POST', '/complaints', {
    token: alice,
    form: form(valid() as Record<string, string>, [
      { field: 'image', blob: new Blob(['hello'], { type: 'text/plain' }), name: 'a.txt' },
    ]),
  });
  check(
    'text/plain file -> 400 INVALID_FILE_TYPE',
    asText.status === 400 && asText.body.error?.code === 'INVALID_FILE_TYPE',
    asText.body,
  );
  const fakePng = await call('POST', '/complaints', {
    token: alice,
    form: form(valid() as Record<string, string>, [
      {
        field: 'image',
        blob: new Blob(['MZ this is not a png at all'], { type: 'image/png' }),
        name: 'evil.png',
      },
    ]),
  });
  check(
    'non-image bytes labelled image/png -> 400 INVALID_FILE_TYPE (magic bytes)',
    fakePng.status === 400 && fakePng.body.error?.code === 'INVALID_FILE_TYPE',
    fakePng.body,
  );
  const big = Buffer.alloc(6 * 1024 * 1024);
  TINY_PNG.copy(big);
  const tooBig = await call('POST', '/complaints', {
    token: alice,
    form: form(valid() as Record<string, string>, [
      { field: 'image', blob: imageBlob(big, 'image/png'), name: 'big.png' },
    ]),
  });
  check(
    '6 MB image -> 413 PAYLOAD_TOO_LARGE',
    tooBig.status === 413 && tooBig.body.error?.code === 'PAYLOAD_TOO_LARGE',
    tooBig.body,
  );
  const twoFiles = await call('POST', '/complaints', {
    token: alice,
    form: form(valid() as Record<string, string>, [
      { field: 'image', blob: imageBlob(TINY_PNG, 'image/png'), name: 'a.png' },
      { field: 'image', blob: imageBlob(TINY_PNG, 'image/png'), name: 'b.png' },
    ]),
  });
  check('two images -> 400', twoFiles.status === 400, twoFiles.body);
  const wrongField = await call('POST', '/complaints', {
    token: alice,
    form: form(valid() as Record<string, string>, [
      { field: 'photo', blob: imageBlob(TINY_PNG, 'image/png'), name: 'a.png' },
    ]),
  });
  check('file in wrong field "photo" -> 400', wrongField.status === 400, wrongField.body);
  const invalidWithImage = await call('POST', '/complaints', {
    token: alice,
    form: form({ title: 'x' }, [
      { field: 'image', blob: imageBlob(TINY_PNG, 'image/png'), name: 'a.png' },
    ]),
  });
  check(
    'invalid fields + valid image -> 422 (validated before upload)',
    invalidWithImage.status === 422,
    invalidWithImage.body,
  );

  section('Cloudinary not configured (server B)');
  const bAlice = (
    await call('POST', '/auth/login', {
      base: srvB.base,
      json: { email: 'alice@example.test', password: PASSWORD },
    })
  ).body.data!.token as string;
  const bNoImg = await call('POST', '/complaints', {
    base: srvB.base,
    token: bAlice,
    json: valid({ title: 'Submitted while uploads off' }),
  });
  check('complaint without image still works -> 201', bNoImg.status === 201, bNoImg.body);
  const before503 = await Complaint.countDocuments();
  const bImg = await call('POST', '/complaints', {
    base: srvB.base,
    token: bAlice,
    form: form(valid() as Record<string, string>, [
      { field: 'image', blob: imageBlob(TINY_PNG, 'image/png'), name: 'a.png' },
    ]),
  });
  check(
    'with image -> 503 IMAGE_UPLOAD_UNAVAILABLE',
    bImg.status === 503 && bImg.body.error?.code === 'IMAGE_UPLOAD_UNAVAILABLE',
    bImg.body,
  );
  check('no complaint created on 503', (await Complaint.countDocuments()) === before503);

  section('Cloudinary failure (server C, wrong secret)');
  const cAlice = (
    await call('POST', '/auth/login', {
      base: srvC.base,
      json: { email: 'alice@example.test', password: PASSWORD },
    })
  ).body.data!.token as string;
  const before502 = await Complaint.countDocuments();
  const cImg = await call('POST', '/complaints', {
    base: srvC.base,
    token: cAlice,
    form: form(valid() as Record<string, string>, [
      { field: 'image', blob: imageBlob(TINY_PNG, 'image/png'), name: 'a.png' },
    ]),
  });
  check(
    'upload rejected by Cloudinary -> 502 IMAGE_UPLOAD_FAILED',
    cImg.status === 502 && cImg.body.error?.code === 'IMAGE_UPLOAD_FAILED',
    cImg.body,
  );
  check(
    '502 response has no Cloudinary internals',
    !/cloudinary|api_key|signature|stack/i.test(cImg.body.error?.message ?? '') &&
      !cImg.raw.includes('stack'),
  );
  check('no complaint created on 502', (await Complaint.countDocuments()) === before502);

  section('Image cleanup when the database write fails');
  // Call the real service with input that passes the type system but fails
  // Mongoose validation (title shorter than the schema's minlength), which
  // makes Complaint.create throw after the upload succeeded.
  const counterBefore =
    (await Counter.findById(`complaint-${new Date().getUTCFullYear()}`).lean())?.seq ?? 0;
  const dbFailure = await createComplaint(
    {
      id: aliceUser!._id.toString(),
      name: 'Alice',
      email: 'alice@example.test',
      role: 'citizen',
      isDemo: false,
    },
    { ...valid(), title: 'abc' } as never,
    { buffer: TINY_PNG },
  ).then(
    () => 'created',
    (err: Error) => err.name,
  );
  const orphanId = `CIV-${new Date().getUTCFullYear()}-${String(counterBefore + 1).padStart(6, '0')}`;
  check('service throws the database ValidationError', dbFailure === 'ValidationError', dbFailure);
  check(
    'uploaded image was deleted from Cloudinary',
    !(await cloudinaryResourceIds()).some((id) =>
      id.startsWith(`civictrack-smoke/complaints/${orphanId}-`),
    ),
  );
  check('no complaint saved', !(await Complaint.exists({ complaintId: orphanId })));

  /* ------------------------------------------------------------------ */
  section('Complaint ID uniqueness under concurrency');
  const burst = await Promise.all(
    Array.from({ length: 100 }, () => nextComplaintId(new Date('2099-06-01T00:00:00Z'))),
  );
  const burstNumbers = burst.map((id) => Number(id.slice(-6))).sort((a, b) => a - b);
  check(
    '100 concurrent nextComplaintId() on a brand-new year counter: all unique',
    new Set(burst).size === 100,
  );
  check(
    '...and exactly 1..100 with no gaps',
    burstNumbers.every((n, i) => n === i + 1),
    burstNumbers.slice(0, 5),
  );
  await Counter.deleteOne({ _id: 'complaint-2099' });

  const citizens = await Promise.all(['c1', 'c2', 'c3'].map((t) => register(`Burst ${t}`, t)));
  const concurrent = await Promise.all(
    citizens.flatMap((token, i) =>
      Array.from({ length: 10 }, (_, j) =>
        call('POST', '/complaints', {
          token,
          json: valid({ title: `Concurrent complaint ${i}-${j}` }),
        }),
      ),
    ),
  );
  const burstIds = concurrent.map((r) => complaintOf(r)?.complaintId);
  check(
    '30 simultaneous POST /complaints (3 users) -> all 201',
    concurrent.every((r) => r.status === 201),
    concurrent.map((r) => r.status),
  );
  check('30 distinct complaint IDs', new Set(burstIds).size === 30);
  check(
    'DB has no duplicate complaintIds',
    (
      await Complaint.aggregate([
        { $group: { _id: '$complaintId', n: { $sum: 1 } } },
        { $match: { n: { $gt: 1 } } },
      ])
    ).length === 0,
  );

  section('Submission rate limit (20 per hour per citizen)');
  const more = [];
  for (let i = 0; i < 11; i++)
    more.push(
      (
        await call('POST', '/complaints', {
          token: citizens[0],
          json: valid({ title: `Rate limit probe ${i}` }),
        })
      ).status,
    );
  check(
    'submissions 11-20 succeed, 21st -> 429',
    more.slice(0, 10).every((s) => s === 201) && more[10] === 429,
    more,
  );
  check(
    'limit is per user: another citizen can still submit',
    (
      await call('POST', '/complaints', {
        token: citizens[1],
        json: valid({ title: 'Other user still fine' }),
      })
    ).status === 201,
  );

  /* ------------------------------------------------------------------ */
  section('Citizen ownership');
  const aliceId = k1.complaintId;
  const bobView = await call('GET', `/complaints/my/${aliceId}`, { token: bob });
  const missing = await call('GET', '/complaints/my/CIV-2026-999999', { token: bob });
  check("Bob reading Alice's complaint -> 404", bobView.status === 404, bobView.body);
  check(
    '...identical to a non-existent ID (no existence leak)',
    bobView.body.error?.message === missing.body.error?.message && missing.status === 404,
  );
  check(
    "Bob's list does not include Alice's complaints",
    listOf(await call('GET', '/complaints/my', { token: bob })).length === 0,
  );
  // Alice owns 5: k1, sneaky, with-image, multipart-no-image, and the one filed via server B.
  const aliceTotal = await Complaint.countDocuments({ citizen: aliceUser!._id });
  check('(precondition) Alice owns 5 complaints in the DB', aliceTotal === 5, aliceTotal);
  const spoofed = await call('GET', `/complaints/my?citizen=${bobUser!._id.toString()}`, {
    token: alice,
  });
  check(
    "?citizen=<Bob's id> on Alice's list is ignored (still Alice's 5)",
    spoofed.status === 200 && spoofed.body.meta?.total === 5,
    spoofed.body.meta,
  );
  const own = await call('GET', `/complaints/my/${aliceId}`, { token: alice });
  check(
    'Alice reads her own complaint with full history',
    own.status === 200 && complaintOf(own).statusHistory.length === 1,
  );
  check(
    'lowercase complaint ID is accepted',
    (await call('GET', `/complaints/my/${aliceId.toLowerCase()}`, { token: alice })).status === 200,
  );
  const malformed = await call('GET', '/complaints/my/not-an-id', { token: alice });
  check(
    'malformed complaint ID -> 422 with params.complaintId',
    malformed.status === 422 && fieldsOf(malformed).includes('params.complaintId'),
    malformed.body,
  );

  section('Citizen list: pagination, filters, search, sorting');
  const p1 = await call('GET', '/complaints/my?limit=2&page=1', { token: alice });
  const p2 = await call('GET', '/complaints/my?limit=2&page=2', { token: alice });
  const p3 = await call('GET', '/complaints/my?limit=2&page=3', { token: alice });
  const p4 = await call('GET', '/complaints/my?limit=2&page=4', { token: alice });
  check(
    'meta: total 5, totalPages 3, limit 2',
    p1.body.meta?.total === 5 && p1.body.meta.totalPages === 3 && p1.body.meta.limit === 2,
    p1.body.meta,
  );
  const pagedIds = [...listOf(p1), ...listOf(p2), ...listOf(p3)].map((c) => c.complaintId);
  check(
    'pages 1-3 hold 2+2+1 items, all distinct',
    listOf(p1).length === 2 &&
      listOf(p2).length === 2 &&
      listOf(p3).length === 1 &&
      new Set(pagedIds).size === 5,
    pagedIds,
  );
  check('page past the end -> empty list', listOf(p4).length === 0);
  const desc = listOf(
    await call('GET', '/complaints/my?sortBy=createdAt&order=desc', { token: alice }),
  ).map((c) => c.createdAt as string);
  const asc = listOf(
    await call('GET', '/complaints/my?sortBy=createdAt&order=asc', { token: alice }),
  ).map((c) => c.createdAt as string);
  check(
    'order=desc is newest first; asc is the reverse',
    desc.length === 5 &&
      JSON.stringify(desc) === JSON.stringify([...asc].reverse()) &&
      desc[0]! >= desc[4]!,
  );
  check(
    'filter category=streetlight -> 1',
    listOf(await call('GET', '/complaints/my?category=streetlight', { token: alice })).length === 1,
  );
  check(
    'filter status=pending -> 5',
    (await call('GET', '/complaints/my?status=pending', { token: alice })).body.meta?.total === 5,
  );
  check(
    'search "streetlight" (title, case-insensitive) -> 1',
    listOf(await call('GET', '/complaints/my?search=STREETLIGHT', { token: alice })).length === 1,
  );
  check(
    'search by address "mg road" -> 5',
    (await call('GET', '/complaints/my?search=mg%20road', { token: alice })).body.meta?.total === 5,
  );
  const regexy = await call('GET', `/complaints/my?search=${encodeURIComponent('(.*)+$[')}`, {
    token: alice,
  });
  check(
    'regex metacharacters are matched literally -> 200, 0 results',
    regexy.status === 200 && regexy.body.meta?.total === 0,
    regexy.body,
  );
  check(
    'limit=500 -> 422',
    (await call('GET', '/complaints/my?limit=500', { token: alice })).status === 422,
  );
  check(
    'page=0 -> 422',
    (await call('GET', '/complaints/my?page=0', { token: alice })).status === 422,
  );
  check(
    'sortBy=password -> 422',
    (await call('GET', '/complaints/my?sortBy=password', { token: alice })).status === 422,
  );
  check(
    'status=bogus -> 422',
    (await call('GET', '/complaints/my?status=bogus', { token: alice })).status === 422,
  );
  const inject = await call('GET', '/complaints/my?status[$ne]=pending', { token: alice });
  check(
    'operator injection status[$ne]=... is ignored (not applied as a query operator)',
    inject.status === 200 && inject.body.meta?.total === 5,
    inject.body,
  );
  const repeated = await call('GET', '/complaints/my?status=pending&status=resolved', {
    token: alice,
  });
  check('repeated query param (array) -> 422', repeated.status === 422, repeated.body);

  /* ------------------------------------------------------------------ */
  section('Admin list and detail');
  const all = await call('GET', '/complaints?limit=50', { token: admin });
  const totalInDb = await Complaint.countDocuments();
  check(
    'admin sees every complaint (meta.total = DB count)',
    all.status === 200 && all.body.meta?.total === totalInDb,
    { meta: all.body.meta, totalInDb },
  );
  check(
    'admin view includes citizen name + email',
    listOf(all).every((c) => typeof (c.citizen as { email?: string })?.email === 'string'),
  );
  check('admin responses contain no password hash', !/\$2[aby]\$|"password"/.test(all.raw));
  check(
    'search by exact complaint ID -> 1',
    listOf(await call('GET', `/complaints?search=${aliceId}`, { token: admin })).length === 1,
  );
  check(
    'filter category=garbage -> 1',
    (await call('GET', '/complaints?category=garbage', { token: admin })).body.meta?.total === 1,
  );
  check(
    'filter department=unassigned -> all',
    (await call('GET', '/complaints?department=unassigned', { token: admin })).body.meta?.total ===
      totalInDb,
  );
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  check(
    `from=${today}&to=${today} (date-only "to" includes the whole day) -> all`,
    (await call('GET', `/complaints?from=${today}&to=${today}`, { token: admin })).body.meta
      ?.total === totalInDb,
  );
  check(
    'from=tomorrow -> 0',
    (await call('GET', `/complaints?from=${tomorrow}`, { token: admin })).body.meta?.total === 0,
  );
  check(
    'to=yesterday -> 0',
    (await call('GET', `/complaints?to=${yesterday}`, { token: admin })).body.meta?.total === 0,
  );
  check(
    'from after to -> 422',
    (await call('GET', `/complaints?from=${tomorrow}&to=${yesterday}`, { token: admin })).status ===
      422,
  );
  check(
    'invalid date -> 422',
    (await call('GET', '/complaints?from=not-a-date', { token: admin })).status === 422,
  );
  check(
    'department=bogus -> 422',
    (await call('GET', '/complaints?department=bogus', { token: admin })).status === 422,
  );
  const detail = await call('GET', `/complaints/${ki.complaintId}`, { token: admin });
  check(
    'admin detail includes imagePublicId and citizen',
    detail.status === 200 &&
      publicIdPattern(String(ki.complaintId)).test(String(complaintOf(detail).imagePublicId)) &&
      (complaintOf(detail).citizen as { name?: string }).name === 'Alice Citizen',
    complaintOf(detail),
  );
  check(
    'admin detail for unknown ID -> 404',
    (await call('GET', '/complaints/CIV-2026-999999', { token: admin })).status === 404,
  );

  /* ------------------------------------------------------------------ */
  section('Status lifecycle');
  const X = k1.complaintId;
  const patch = (id: string, json: unknown, token = admin) =>
    call('PATCH', `/complaints/${id}/status`, { json, token });
  const skip = await patch(X, { status: 'resolved' });
  check(
    'pending -> resolved -> 409 INVALID_STATUS_TRANSITION',
    skip.status === 409 && skip.body.error?.code === 'INVALID_STATUS_TRANSITION',
    skip.body,
  );
  check(
    '409 details list allowed next statuses',
    JSON.stringify((skip.body.error?.details as { allowed?: string[] })?.allowed) ===
      '["in_progress","rejected"]',
    skip.body.error?.details,
  );
  check(
    'failed transition left history unchanged',
    (await Complaint.findOne({ complaintId: X }).lean())?.statusHistory.length === 1,
  );
  const noReason = await patch(X, { status: 'rejected' });
  check(
    'reject without remarks -> 422 (field body.remarks)',
    noReason.status === 422 && fieldsOf(noReason).includes('body.remarks'),
    noReason.body,
  );
  check('invalid status value -> 422', (await patch(X, { status: 'done' })).status === 422);
  check(
    'same status (pending -> pending) -> 409',
    (await patch(X, { status: 'pending' })).status === 409,
  );

  const toProgress = await patch(X, {
    status: 'in_progress',
    remarks: 'Crew scheduled for Monday',
  });
  const xp = complaintOf(toProgress);
  const lastEntry = xp?.statusHistory.at(-1) as Record<string, unknown> | undefined;
  check(
    'pending -> in_progress -> 200',
    toProgress.status === 200 && xp.status === 'in_progress',
    toProgress.body,
  );
  check(
    'history entry: from pending to in_progress, admin actor, remarks, timestamp',
    xp?.statusHistory.length === 2 &&
      lastEntry?.fromStatus === 'pending' &&
      lastEntry.toStatus === 'in_progress' &&
      lastEntry.changedByRole === 'admin' &&
      (lastEntry.changedBy as { name?: string })?.name === 'Smoke Admin' &&
      lastEntry.remarks === 'Crew scheduled for Monday' &&
      !Number.isNaN(Date.parse(String(lastEntry.changedAt))),
    lastEntry,
  );
  check(
    'remarks with a status change become the current adminRemarks',
    xp?.adminRemarks === 'Crew scheduled for Monday',
  );
  check('in_progress -> pending -> 409', (await patch(X, { status: 'pending' })).status === 409);
  check('in_progress -> resolved -> 200', (await patch(X, { status: 'resolved' })).status === 200);
  const fromResolved = await patch(X, { status: 'in_progress' });
  check(
    'resolved -> in_progress -> 409 (final state)',
    fromResolved.status === 409 &&
      /can no longer change/.test(fromResolved.body.error?.message ?? ''),
    fromResolved.body,
  );
  check(
    'resolved -> rejected -> 409',
    (await patch(X, { status: 'rejected', remarks: 'late' })).status === 409,
  );

  const Y = ks.complaintId;
  check(
    'pending -> rejected with remarks -> 200',
    (await patch(Y, { status: 'rejected', remarks: 'Duplicate of an existing report' })).status ===
      200,
  );
  check(
    'rejected -> in_progress -> 409',
    (await patch(Y, { status: 'in_progress' })).status === 409,
  );
  const W = complaintOf(noImgForm).complaintId;
  await patch(W, { status: 'in_progress' });
  check(
    'in_progress -> rejected with remarks -> 200',
    (await patch(W, { status: 'rejected', remarks: 'Outside municipal limits' })).status === 200,
  );
  check(
    'unknown complaint -> 404',
    (await patch('CIV-2026-999999', { status: 'in_progress' })).status === 404,
  );

  const citizenX = complaintOf(await call('GET', `/complaints/my/${X}`, { token: alice }));
  check(
    'citizen sees full history (3 entries) with remarks',
    citizenX.statusHistory.length === 3 &&
      citizenX.statusHistory[1]?.remarks === 'Crew scheduled for Monday',
  );
  check(
    'citizen history shows role only, no admin identity',
    citizenX.statusHistory.every((e) => !('changedBy' in e)) &&
      !JSON.stringify(citizenX).includes('Smoke Admin'),
  );

  section('Concurrent status updates (compare-and-swap)');
  const Z = burstIds[0]!;
  const race = await Promise.all(
    Array.from({ length: 5 }, () => patch(Z, { status: 'in_progress' })),
  );
  const raceOk = race.filter((r) => r.status === 200).length;
  check(
    '5 simultaneous pending -> in_progress: exactly one 200',
    raceOk === 1,
    race.map((r) => r.status),
  );
  check(
    'the others get 409 (STATUS_CONFLICT or INVALID_STATUS_TRANSITION)',
    race.filter((r) => r.status === 409).length === 4,
  );
  check(
    'exactly one history entry was added',
    (await Complaint.findOne({ complaintId: Z }).lean())?.statusHistory.length === 2,
  );
  const inconsistent = (await Complaint.find().lean()).filter(
    (c) => c.statusHistory.at(-1)?.toStatus !== c.status,
  );
  check(
    "DB invariant: every complaint's last history entry matches its status",
    inconsistent.length === 0,
    inconsistent.map((c) => c.complaintId),
  );

  /* ------------------------------------------------------------------ */
  section('Department assignment');
  const assign = (id: string, json: unknown) =>
    call('PATCH', `/complaints/${id}/assign`, { json, token: admin });
  const asg = await assign(Z, { department: 'roads_infrastructure' });
  const za = complaintOf(asg);
  check(
    'assign -> 200 with department, assignedBy, assignedAt',
    asg.status === 200 &&
      za.assignedDepartment === 'roads_infrastructure' &&
      (za.assignedBy as { name?: string })?.name === 'Smoke Admin' &&
      !!za.assignedAt,
    za,
  );
  check(
    're-assign while open -> 200',
    (await assign(Z, { department: 'general_administration' })).status === 200,
  );
  check(
    'filter department=general_administration -> 1',
    (await call('GET', '/complaints?department=general_administration', { token: admin })).body.meta
      ?.total === 1,
  );
  check('invalid department -> 422', (await assign(Z, { department: 'police' })).status === 422);
  const closed = await assign(X, { department: 'sanitation' });
  check(
    'assign a resolved complaint -> 409 COMPLAINT_CLOSED',
    closed.status === 409 && closed.body.error?.code === 'COMPLAINT_CLOSED',
    closed.body,
  );
  check(
    'assign unknown complaint -> 404',
    (await assign('CIV-2026-999999', { department: 'sanitation' })).status === 404,
  );
  const zCitizen = complaintOf(await call('GET', `/complaints/my/${Z}`, { token: citizens[0] }));
  check(
    'citizen sees the department but not who assigned it',
    zCitizen.assignedDepartment === 'general_administration' && !('assignedBy' in zCitizen),
  );

  section('Admin remarks');
  const rem = (id: string, json: unknown) =>
    call('PATCH', `/complaints/${id}/remarks`, { json, token: admin });
  const r1 = await rem(Z, { remarks: '  Work order #4411 raised  ' });
  check(
    'update remarks -> 200, trimmed, remarksUpdatedBy set',
    r1.status === 200 &&
      complaintOf(r1).adminRemarks === 'Work order #4411 raised' &&
      (complaintOf(r1).remarksUpdatedBy as { name?: string })?.name === 'Smoke Admin',
    complaintOf(r1),
  );
  check(
    'remarks on a resolved complaint are allowed -> 200',
    (await rem(X, { remarks: 'Fixed and inspected' })).status === 200,
  );
  check('empty remarks -> 422', (await rem(Z, { remarks: '   ' })).status === 422);
  check(
    'remarks over 1000 chars -> 422',
    (await rem(Z, { remarks: 'x'.repeat(1001) })).status === 422,
  );
  check(
    'remarks on unknown complaint -> 404',
    (await rem('CIV-2026-999999', { remarks: 'hi' })).status === 404,
  );
  check(
    'citizen sees updated remarks',
    complaintOf(await call('GET', `/complaints/my/${Z}`, { token: citizens[0] })).adminRemarks ===
      'Work order #4411 raised',
  );

  /* ------------------------------------------------------------------ */
  section('Records are preserved (no delete endpoint in v1)');
  const del = await call('DELETE', `/complaints/my/${ki.complaintId}`, { token: alice });
  check(
    'DELETE /complaints/my/:id -> 404 NOT_FOUND (no such route)',
    del.status === 404 && del.body.error?.code === 'NOT_FOUND',
    del.body,
  );
  check(
    'complaint and its image are still there',
    !!(await Complaint.exists({ complaintId: ki.complaintId })) &&
      (await cloudinaryResourceIds()).includes(String(kiDb?.imagePublicId)),
  );

  /* ------------------------------------------------------------------ */
  section('No leaks');
  check(
    'no request returned 500',
    !statusesSeen.includes(500),
    statusesSeen.filter((s) => s >= 500 && s !== 502 && s !== 503),
  );
  const secrets = [
    env.JWT_SECRET,
    env.MONGODB_URI,
    env.CLOUDINARY_API_SECRET,
    env.CLOUDINARY_API_KEY,
    new URL(env.MONGODB_URI.replace('mongodb+srv', 'http')).password,
  ].filter((s): s is string => !!s && s.length >= 6);
  const allLogs = servers.map((s) => s.logs()).join('\n');
  check(
    'server logs contain no JWT secret, Mongo URI/password or Cloudinary key/secret',
    secrets.every((s) => !allLogs.includes(s)),
  );
  check(
    "server C logs don't contain the (wrong) secret it was given",
    !srvC.logs().includes('deliberately-wrong-secret-value'),
  );
  check('upload failure was logged for operators', /\[images\] Upload failed/.test(srvC.logs()));
}

main()
  .catch(h.recordCrash)
  .finally(async () => {
    try {
      await Promise.all(servers.map((s) => s.stop()));
      await wipe();
      const left = await cloudinaryResourceIds();
      console.log(
        `\nCleanup: smoke DB dropped, smoke Cloudinary folder now has ${left.length} file(s).`,
      );
      await disconnectDatabase();
    } catch (err) {
      h.recordCrash(err);
    }
    process.exit(h.summary());
  });
