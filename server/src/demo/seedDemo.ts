/**
 * Idempotent demo seed. Creates the public demo accounts, synthetic
 * residents and ~25 synthetic complaints (with generated illustrations).
 *
 * Safety rules:
 * - It never deletes anything, and it never touches a record that isn't
 *   marked `isDemo`. If a configured demo email already belongs to a normal
 *   account, it stops without changing anything.
 * - Running it again changes nothing: accounts are matched by email, and
 *   each complaint has a fixed Idempotency-Key, so a second run finds it and
 *   uploads nothing.
 * - Existing demo account passwords are never overwritten.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { User } from '../models/User.js';
import { Complaint } from '../models/Complaint.js';
import * as complaintService from '../services/complaint.service.js';
import { isImageStorageEnabled } from '../services/imageStorage.service.js';
import { DEMO_SEED_KEY_PREFIX } from '../services/demo.js';
import type { AuthUser } from '../types/express.js';
import { stripImageMetadata } from '../utils/imageMetadata.js';
import {
  DEMO_COMPLAINTS,
  DEMO_EMAIL_DOMAIN,
  DEMO_RESIDENTS,
  DEMO_STAFF,
  type DemoComplaint,
  type DemoOwner,
} from './demoData.js';

/** server/demo/illustrations, from src/demo or dist/demo alike. */
const ILLUSTRATIONS = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../demo/illustrations',
);

export interface DemoAccounts {
  adminEmail: string;
  adminPassword: string;
  citizenEmail: string;
  citizenPassword: string;
}

export interface SeedReport {
  usersCreated: number;
  complaintsCreated: number;
  complaintsExisting: number;
  photosUploaded: number;
}

export class DemoSeedError extends Error {}

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

/** Find a demo account by email, or create it. Refuses to adopt a non-demo account. */
async function ensureDemoUser(
  email: string,
  name: string,
  role: 'citizen' | 'admin',
  password: string,
  report: SeedReport,
): Promise<AuthUser> {
  const existing = await User.findOne({ email: email.toLowerCase() })
    .select('name email role isDemo')
    .lean();
  if (existing) {
    if (!existing.isDemo || existing.role !== role) {
      throw new DemoSeedError(
        `${email} already belongs to a ${existing.isDemo ? 'demo' : 'normal'} ${existing.role} account. ` +
          'Refusing to change it; choose a different demo email.',
      );
    }
    return {
      id: existing._id.toString(),
      name: existing.name,
      email: existing.email,
      role,
      isDemo: true,
    };
  }
  const created = await User.create({ name, email, password, role, isDemo: true });
  report.usersCreated += 1;
  return { id: created._id.toString(), name, email: created.email, role, isDemo: true };
}

/** A password nobody knows: these accounts exist only to own and handle seeded data. */
const unusablePassword = () => `${randomBytes(24).toString('base64url')}a1`;

/** Planned timestamps for a complaint's lifecycle, all in the past. */
function timeline(item: DemoComplaint, index: number, now: number) {
  const created = now - item.daysAgo * DAY - ((index * 37) % 9) * HOUR - 2 * HOUR;
  const clamp = (t: number) => Math.min(t, now - 10 * 60 * 1000);
  const assigned = clamp(created + 3 * HOUR);
  const started = clamp(created + 20 * HOUR);
  const closed =
    item.status === 'resolved'
      ? clamp(created + (item.resolveAfterDays ?? 3) * DAY)
      : clamp(created + 26 * HOUR);
  return { created, assigned, started, closed };
}

/**
 * Move a fresh complaint to its planned status, then rewrite its dates so
 * the dataset spans the last 60 days. Only runs on a record this seed just
 * created (or left half-done), always filtered by `isDemo: true`.
 */
async function applyLifecycle(
  complaintId: string,
  item: DemoComplaint,
  staff: AuthUser,
  times: ReturnType<typeof timeline>,
) {
  // The seed runs with server access, not through an API session, so the
  // read-only guard for demo admins doesn't apply to its staff actor.
  const actor: AuthUser = { ...staff, isDemo: false };
  const current = await Complaint.findOne({ complaintId, isDemo: true }).select('status').lean();
  if (!current) throw new DemoSeedError(`${complaintId} is not a demo complaint`);

  if (item.department && current.status === 'pending') {
    await complaintService.assignDepartment(actor, complaintId, item.department);
  }
  const steps: ('in_progress' | 'resolved' | 'rejected')[] =
    item.status === 'in_progress'
      ? ['in_progress']
      : item.status === 'resolved'
        ? ['in_progress', 'resolved']
        : item.status === 'rejected'
          ? ['rejected']
          : [];
  for (const [i, step] of steps.entries()) {
    const now = (await Complaint.findOne({ complaintId }).select('status').lean())?.status;
    if (now === item.status || now === step) continue;
    const last = i === steps.length - 1;
    await complaintService.updateStatus(actor, complaintId, {
      status: step,
      ...(last && item.remarks ? { remarks: item.remarks } : {}),
    });
  }

  // Backdate every timestamp (raw driver update: Mongoose would set "now").
  const doc = await Complaint.findOne({ complaintId, isDemo: true }).lean();
  if (!doc) return;
  const history = doc.statusHistory.map((h) => ({
    ...h,
    changedAt: new Date(
      h.toStatus === 'pending' && h.fromStatus === null
        ? times.created
        : h.toStatus === 'in_progress'
          ? times.started
          : times.closed,
    ),
  }));
  const updatedAt = new Date(
    Math.max(...history.map((h) => h.changedAt.getTime()), times.assigned),
  );
  await Complaint.collection.updateOne(
    { complaintId, isDemo: true },
    {
      $set: {
        createdAt: new Date(times.created),
        updatedAt,
        statusHistory: history,
        ...(doc.assignedAt && { assignedAt: new Date(times.assigned) }),
        ...(doc.remarksUpdatedAt && { remarksUpdatedAt: updatedAt }),
      },
    },
  );
}

export async function seedDemo(
  accounts: DemoAccounts,
  log: (line: string) => void = console.log,
): Promise<SeedReport> {
  const report: SeedReport = {
    usersCreated: 0,
    complaintsCreated: 0,
    complaintsExisting: 0,
    photosUploaded: 0,
  };
  const photos = isImageStorageEnabled();
  if (!photos) log('[demo] Cloudinary is not configured: seeding without illustrations.');

  await ensureDemoUser(
    accounts.adminEmail,
    'Demo Reviewer',
    'admin',
    accounts.adminPassword,
    report,
  );
  const owners = new Map<DemoOwner, AuthUser>();
  owners.set(
    'demo-citizen',
    await ensureDemoUser(
      accounts.citizenEmail,
      'Demo Citizen',
      'citizen',
      accounts.citizenPassword,
      report,
    ),
  );
  for (const resident of DEMO_RESIDENTS) {
    owners.set(
      resident.key,
      await ensureDemoUser(
        `${resident.key}@${DEMO_EMAIL_DOMAIN}`,
        resident.name,
        'citizen',
        unusablePassword(),
        report,
      ),
    );
  }
  const staff = await ensureDemoUser(
    `${DEMO_STAFF.key}@${DEMO_EMAIL_DOMAIN}`,
    DEMO_STAFF.name,
    'admin',
    unusablePassword(),
    report,
  );

  const now = Date.now();
  for (const [index, item] of DEMO_COMPLAINTS.entries()) {
    const key = `${DEMO_SEED_KEY_PREFIX}complaint-${String(index + 1).padStart(2, '0')}`;
    const owner = owners.get(item.owner)!;
    const existing = await Complaint.findOne({ citizen: owner.id, submissionKey: key })
      .select('complaintId status isDemo')
      .lean();
    if (existing && !existing.isDemo) {
      throw new DemoSeedError(`a non-demo complaint uses the demo key ${key}`);
    }
    if (existing && existing.status === item.status) {
      report.complaintsExisting += 1;
      continue;
    }
    let complaintId = existing?.complaintId;
    if (complaintId) {
      // Left half-done by an interrupted run: finish its lifecycle.
      report.complaintsExisting += 1;
    } else {
      const image =
        photos && item.photo
          ? {
              buffer: stripImageMetadata(
                readFileSync(path.join(ILLUSTRATIONS, `${item.category}.jpg`)),
                'jpeg',
              ),
            }
          : undefined;
      const { complaint, replayed } = await complaintService.submitComplaint(
        owner,
        {
          title: item.title,
          description: item.description,
          category: item.category,
          address: item.address,
          locationDetails: item.locationDetails,
        },
        image,
        key,
        { demoSeed: true },
      );
      complaintId = complaint.complaintId;
      if (replayed) report.complaintsExisting += 1;
      else {
        report.complaintsCreated += 1;
        if (image) report.photosUploaded += 1;
      }
    }
    await applyLifecycle(complaintId, item, staff, timeline(item, index, now));
  }
  log(
    `[demo] users created: ${report.usersCreated}, complaints created: ${report.complaintsCreated}, ` +
      `already present: ${report.complaintsExisting}, illustrations uploaded: ${report.photosUploaded}`,
  );
  return report;
}
