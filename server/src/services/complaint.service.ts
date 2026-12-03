import { createHash } from 'node:crypto';
import mongoose, { type QueryFilter, type Types, type UpdateQuery } from 'mongoose';
import {
  COMPLAINT_ID_PATTERN,
  COMPLAINT_STATUSES,
  OPEN_STATUSES,
  STATUS_TRANSITIONS,
  canTransition,
  type ComplaintStatus,
  type Department,
} from '../constants/complaints.js';
import type { Role } from '../constants/roles.js';
import { Complaint, type IComplaint, type IStatusHistoryEntry } from '../models/Complaint.js';
import type { AuthUser } from '../types/express.js';
import { ApiError } from '../utils/ApiError.js';
import type { PaginationMeta } from '../utils/apiResponse.js';
import type {
  CreateComplaintInput,
  ListAllComplaintsQuery,
  ListMyComplaintsQuery,
  UpdateStatusInput,
} from '../validators/complaint.validators.js';
import { nextComplaintId } from './complaintId.service.js';
import {
  DEMO_CITIZEN_COMPLAINT_CAP,
  DEMO_SEED_KEY_PREFIX,
  adminScope,
  assertCanModify,
  demoCapReached,
  demoUploadsDisabled,
} from './demo.js';
import { deleteImage, isImageStorageEnabled, uploadImage } from './imageStorage.service.js';

/* -------------------------------------------------------------------------- */
/* Serialisation: two audiences, two explicit allowlists                       */
/* -------------------------------------------------------------------------- */

type LeanComplaint = IComplaint & { _id: Types.ObjectId };

/** A reference that may or may not have been populated with user fields. */
interface UserRef {
  id: string;
  name?: string;
  email?: string;
}

function toUserRef(value: unknown): UserRef | null {
  if (!value) return null;
  if (typeof value === 'object' && 'name' in value) {
    const user = value as { _id: Types.ObjectId; name: string; email?: string };
    return { id: user._id.toString(), name: user.name, email: user.email };
  }
  return { id: String(value) };
}

/**
 * Citizen view. Hides internal fields: Cloudinary public ID, admin user
 * IDs and names. History entries say who acted by role ("admin"), not by
 * name.
 */
export function toCitizenComplaint(c: LeanComplaint) {
  return {
    complaintId: c.complaintId,
    title: c.title,
    description: c.description,
    category: c.category,
    address: c.address,
    locationDetails: c.locationDetails ?? null,
    imageUrl: c.imageUrl ?? null,
    status: c.status,
    assignedDepartment: c.assignedDepartment ?? null,
    assignedAt: c.assignedAt ?? null,
    adminRemarks: c.adminRemarks ?? null,
    remarksUpdatedAt: c.remarksUpdatedAt ?? null,
    statusHistory: c.statusHistory.map((h) => ({
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      changedByRole: h.changedByRole,
      remarks: h.remarks ?? null,
      changedAt: h.changedAt,
    })),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

/** Admin view: everything a case worker needs, including who did what. */
export function toAdminComplaint(c: LeanComplaint) {
  return {
    ...toCitizenComplaint(c),
    id: c._id.toString(),
    citizen: toUserRef(c.citizen),
    imagePublicId: c.imagePublicId ?? null,
    assignedBy: toUserRef(c.assignedBy),
    remarksUpdatedBy: toUserRef(c.remarksUpdatedBy),
    statusHistory: c.statusHistory.map((h) => ({
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      changedBy: toUserRef(h.changedBy),
      changedByRole: h.changedByRole,
      remarks: h.remarks ?? null,
      changedAt: h.changedAt,
    })),
  };
}

export type CitizenComplaint = ReturnType<typeof toCitizenComplaint>;
export type AdminComplaint = ReturnType<typeof toAdminComplaint>;

/**
 * List rows. Lists show a title, category, status, address, photo and
 * dates, never the description or the timeline, so those two fields (the
 * bulk of each document) are neither read from MongoDB nor sent. The
 * detail endpoints still return everything.
 */
const LIST_EXCLUDE = '-description -statusHistory';

export function toCitizenSummary(c: Omit<LeanComplaint, 'description' | 'statusHistory'>) {
  return {
    complaintId: c.complaintId,
    title: c.title,
    category: c.category,
    address: c.address,
    locationDetails: c.locationDetails ?? null,
    imageUrl: c.imageUrl ?? null,
    status: c.status,
    assignedDepartment: c.assignedDepartment ?? null,
    assignedAt: c.assignedAt ?? null,
    adminRemarks: c.adminRemarks ?? null,
    remarksUpdatedAt: c.remarksUpdatedAt ?? null,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export function toAdminSummary(c: Omit<LeanComplaint, 'description' | 'statusHistory'>) {
  return { ...toCitizenSummary(c), id: c._id.toString(), citizen: toUserRef(c.citizen) };
}

/** Admin reads populate the people involved (only name/email, never passwords). */
const ADMIN_POPULATE = [
  { path: 'citizen', select: 'name email' },
  { path: 'assignedBy', select: 'name email' },
  { path: 'remarksUpdatedBy', select: 'name email' },
  { path: 'statusHistory.changedBy', select: 'name email' },
];

/* -------------------------------------------------------------------------- */
/* Query helpers                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Escape regex metacharacters so user search text is matched literally.
 * Without this, input like "(a+)+$" is a pattern that can tie up the
 * database (ReDoS), and "." would match anything.
 */
function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function searchFilter(search: string | undefined): QueryFilter<IComplaint> {
  if (!search) return {};
  // A complete complaint ID ("civ-2026-000123") can only match that one
  // complaint, so look it up through the unique index instead of running
  // an unanchored regex over every document.
  const asId = search.trim().toUpperCase();
  if (COMPLAINT_ID_PATTERN.test(asId)) return { complaintId: asId };
  const pattern = new RegExp(escapeRegex(search), 'i');
  return { $or: [{ complaintId: pattern }, { title: pattern }, { address: pattern }] };
}

/** A date with no time part ("2026-03-31") means "through the end of that day". */
function endOfRange(to: Date): Date {
  const isMidnightUtc =
    to.getUTCHours() === 0 && to.getUTCMinutes() === 0 && to.getUTCSeconds() === 0;
  return isMidnightUtc ? new Date(to.getTime() + 24 * 60 * 60 * 1000 - 1) : to;
}

async function paginate(
  filter: QueryFilter<IComplaint>,
  query: { page: number; limit: number; sortBy: string; order: 'asc' | 'desc' },
  populate: boolean,
): Promise<{ items: LeanComplaint[]; meta: PaginationMeta }> {
  const direction = query.order === 'asc' ? 1 : -1;
  // _id as a tiebreaker keeps page boundaries stable when sort values tie.
  const sort = { [query.sortBy]: direction, _id: direction } as const;

  const find = Complaint.find(filter)
    .select(LIST_EXCLUDE)
    .sort(sort)
    .skip((query.page - 1) * query.limit)
    .limit(query.limit);
  // List rows only show the citizen; the other people are on the detail page.
  if (populate) find.populate({ path: 'citizen', select: 'name email' });

  // An unfiltered count reads the collection's stored document count
  // instead of scanning every document (exact except after an unclean
  // server shutdown, which Atlas recovers from automatically).
  const count =
    Object.keys(filter).length === 0
      ? Complaint.estimatedDocumentCount()
      : Complaint.countDocuments(filter);
  const [items, total] = await Promise.all([find.lean<LeanComplaint[]>(), count]);

  return {
    items,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

async function findForAdmin(
  complaintId: string,
  viewer?: Pick<AuthUser, 'isDemo'>,
): Promise<LeanComplaint> {
  // A demo admin opening a real complaint gets the same 404 as a missing one.
  const complaint = await Complaint.findOne({ complaintId, ...adminScope<IComplaint>(viewer) })
    .populate(ADMIN_POPULATE)
    .lean<LeanComplaint>();
  if (!complaint) throw ApiError.notFound('Complaint not found');
  return complaint;
}

function historyEntry(
  actor: { id: string; role: Role },
  fromStatus: ComplaintStatus | null,
  toStatus: ComplaintStatus,
  remarks?: string,
): Omit<IStatusHistoryEntry, 'changedBy'> & { changedBy: string } {
  return {
    fromStatus,
    toStatus,
    changedBy: actor.id,
    changedByRole: actor.role,
    ...(remarks ? { remarks } : {}),
    changedAt: new Date(),
  };
}

/* -------------------------------------------------------------------------- */
/* Citizen operations                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Create a complaint for the authenticated citizen (no idempotency key).
 * Used by fixtures and tests; the HTTP route uses submitComplaint().
 */
export async function createComplaint(
  user: AuthUser,
  input: CreateComplaintInput,
  image?: { buffer: Buffer },
): Promise<CitizenComplaint> {
  return (await submitComplaint(user, input, image)).complaint;
}

/**
 * SHA-256 over everything that defines a submission: the validated
 * (trimmed) fields and the bytes of the photo, if any. Two requests with
 * the same Idempotency-Key must have the same fingerprint.
 */
export function submissionFingerprint(input: CreateComplaintInput, image?: { buffer: Buffer }) {
  const imageHash = image ? createHash('sha256').update(image.buffer).digest('hex') : null;
  return createHash('sha256')
    .update(
      JSON.stringify([
        input.title,
        input.description,
        input.category,
        input.address,
        input.locationDetails ?? null,
        imageHash,
      ]),
    )
    .digest('hex');
}

/** True if `err` is a duplicate-key error on the (citizen, submissionKey) index. */
function isSubmissionKeyConflict(err: unknown): boolean {
  if (typeof err !== 'object' || err === null || !('code' in err) || err.code !== 11000) {
    return false;
  }
  const { keyPattern, message } = err as { keyPattern?: Record<string, unknown>; message?: string };
  return Boolean(keyPattern?.submissionKey) || /citizen_submissionKey_unique/.test(message ?? '');
}

/**
 * Look up an earlier submission with this key. Same content: return it (a
 * replay). Different content: 422, because returning a complaint the
 * citizen didn't just send would be wrong, and so would filing a second
 * one under the same key.
 */
async function findReplay(userId: string, key: string, fingerprint: string) {
  const existing = await Complaint.findOne({ citizen: userId, submissionKey: key })
    .select('+submissionHash')
    .lean<LeanComplaint>();
  if (!existing) return null;
  if (existing.submissionHash !== fingerprint) {
    throw new ApiError(
      422,
      'IDEMPOTENCY_KEY_MISMATCH',
      'This submission key was already used for a different complaint. Reload the page and submit again.',
    );
  }
  return toCitizenComplaint(existing);
}

async function removeUploadedImage(publicId: string) {
  const removed = await deleteImage(publicId);
  if (!removed) console.error(`[complaints] Orphaned image left behind: ${publicId}`);
}

/**
 * Create a complaint, optionally idempotently.
 *
 * Order: check image storage, reserve ID, upload image, save. The image is
 * uploaded before saving so a complaint never points at a missing file. If
 * saving fails, the uploaded image is deleted.
 *
 * Without a key, every call creates a complaint (the pre-Phase 7 behaviour).
 *
 * With an Idempotency-Key (scoped to the citizen):
 *  1. A complaint already stored under this key is returned as a replay
 *     (or rejected with 422 if the content differs). Nothing is uploaded.
 *  2. Otherwise the photo is uploaded and the complaint inserted with the
 *     key. If a simultaneous request with the same key inserted first, the
 *     unique (citizen, submissionKey) index rejects this insert; we delete
 *     the photo we just uploaded, so no orphan is left, and return the
 *     winner as a replay.
 *
 * Remaining gap: if the process dies between the upload and the insert,
 * that one image is orphaned. Every other failure path deletes it.
 */
export async function submitComplaint(
  user: AuthUser,
  input: CreateComplaintInput,
  image?: { buffer: Buffer },
  idempotencyKey?: string,
  /**
   * Server-side only (the demo seed; never reachable over HTTP): lets a
   * demo resident's seeded complaint carry an illustration.
   */
  options: { demoSeed?: boolean } = {},
): Promise<{ complaint: CitizenComplaint; replayed: boolean }> {
  const fingerprint = idempotencyKey ? submissionFingerprint(input, image) : undefined;
  if (idempotencyKey && fingerprint) {
    const replay = await findReplay(user.id, idempotencyKey, fingerprint);
    if (replay) return { complaint: replay, replayed: true };
  }

  if (user.isDemo && !options.demoSeed) {
    // Shared demo account: text only, and a fixed total so it can't fill
    // the database (the route also rejects multipart before parsing).
    if (image) throw demoUploadsDisabled();
    const filed = await Complaint.countDocuments({ citizen: user.id, isDemo: true });
    const seeded = await Complaint.countDocuments({
      citizen: user.id,
      submissionKey: { $regex: `^${DEMO_SEED_KEY_PREFIX}` },
    });
    if (filed - seeded >= DEMO_CITIZEN_COMPLAINT_CAP) throw demoCapReached();
  }

  if (image && !isImageStorageEnabled()) {
    throw ApiError.serviceUnavailable(
      'IMAGE_UPLOAD_UNAVAILABLE',
      'Image uploads are not available right now. Submit the complaint without a photo.',
    );
  }

  const complaintId = await nextComplaintId();
  const stored = image ? await uploadImage(image.buffer, complaintId) : undefined;

  try {
    const complaint = await Complaint.create({
      complaintId,
      citizen: user.id, // from the verified token, never from the request
      title: input.title,
      description: input.description,
      category: input.category,
      address: input.address,
      locationDetails: input.locationDetails,
      imageUrl: stored?.url,
      imagePublicId: stored?.publicId,
      status: 'pending',
      statusHistory: [historyEntry(user, null, 'pending')],
      isDemo: user.isDemo === true,
      ...(idempotencyKey && { submissionKey: idempotencyKey, submissionHash: fingerprint }),
    });
    return {
      complaint: toCitizenComplaint(complaint.toObject() as LeanComplaint),
      replayed: false,
    };
  } catch (err) {
    if (stored) await removeUploadedImage(stored.publicId);
    if (idempotencyKey && fingerprint && isSubmissionKeyConflict(err)) {
      const winner = await findReplay(user.id, idempotencyKey, fingerprint);
      if (winner) return { complaint: winner, replayed: true };
    }
    throw err;
  }
}

/**
 * Every citizen query includes `citizen: userId` in the filter, so a
 * citizen can only ever match their own complaints, whatever else is sent.
 */
export async function listMyComplaints(userId: string, query: ListMyComplaintsQuery) {
  const filter: QueryFilter<IComplaint> = {
    citizen: userId,
    ...(query.status && { status: query.status }),
    ...(query.category && { category: query.category }),
    ...searchFilter(query.search),
  };
  const { items, meta } = await paginate(filter, query, false);
  return { items: items.map(toCitizenSummary), meta };
}

export interface MyComplaintStats {
  total: number;
  byStatus: Record<ComplaintStatus, number>;
}

/**
 * Counts for the citizen overview in one aggregation, instead of the four
 * list requests (limit 1 each) the dashboard used to make. Uses the
 * { citizen, createdAt } index for the $match.
 */
export async function getMyComplaintStats(userId: string): Promise<MyComplaintStats> {
  const rows = await Complaint.aggregate<{ _id: ComplaintStatus; count: number }>([
    { $match: { citizen: new mongoose.Types.ObjectId(userId) } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = Object.fromEntries(COMPLAINT_STATUSES.map((s) => [s, 0])) as Record<
    ComplaintStatus,
    number
  >;
  for (const row of rows) byStatus[row._id] = row.count;
  return { total: Object.values(byStatus).reduce((a, b) => a + b, 0), byStatus };
}

/**
 * Someone else's complaint returns the same 404 as a missing one. A 403
 * would confirm the ID exists, letting anyone probe other citizens' IDs.
 */
export async function getMyComplaint(userId: string, complaintId: string) {
  const complaint = await Complaint.findOne({ complaintId, citizen: userId }).lean<LeanComplaint>();
  if (!complaint) throw ApiError.notFound('Complaint not found');
  return toCitizenComplaint(complaint);
}

/* -------------------------------------------------------------------------- */
/* Admin operations                                                             */
/* -------------------------------------------------------------------------- */

export async function listAllComplaints(
  query: ListAllComplaintsQuery,
  viewer?: Pick<AuthUser, 'isDemo'>,
) {
  const filter: QueryFilter<IComplaint> = {
    ...adminScope<IComplaint>(viewer),
    ...(query.status && { status: query.status }),
    ...(query.category && { category: query.category }),
    ...(query.department && {
      assignedDepartment: query.department === 'unassigned' ? null : query.department,
    }),
    ...searchFilter(query.search),
  };
  if (query.from || query.to) {
    filter.createdAt = {
      ...(query.from && { $gte: query.from }),
      ...(query.to && { $lte: endOfRange(query.to) }),
    };
  }

  const { items, meta } = await paginate(filter, query, true);
  return { items: items.map(toAdminSummary), meta };
}

export async function getComplaintForAdmin(complaintId: string, viewer?: Pick<AuthUser, 'isDemo'>) {
  return toAdminComplaint(await findForAdmin(complaintId, viewer));
}

/**
 * Change status, following STATUS_TRANSITIONS.
 *
 * 1. Read the current status and check the transition is allowed.
 * 2. Write with a conditional, single-document update:
 *      filter  { complaintId, status: <status read in step 1> }
 *      update  $set status (+ remarks) and $push the history entry
 *    MongoDB applies a single-document update atomically, so the status and
 *    its history entry are saved together or not at all. The status
 *    condition makes it a compare-and-swap: if another admin changed the
 *    status in between, nothing matches and we return 409 instead of
 *    recording a transition from a stale state.
 */
export async function updateStatus(admin: AuthUser, complaintId: string, input: UpdateStatusInput) {
  assertCanModify(admin);
  const current = await Complaint.findOne({ complaintId }).select('status').lean();
  if (!current) throw ApiError.notFound('Complaint not found');

  const from = current.status;
  const to = input.status;

  if (from === to) {
    throw ApiError.conflict(`Complaint is already ${to}`, 'INVALID_STATUS_TRANSITION');
  }
  if (!canTransition(from, to)) {
    throw new ApiError(
      409,
      'INVALID_STATUS_TRANSITION',
      STATUS_TRANSITIONS[from].length === 0
        ? `Complaint is ${from} and can no longer change status`
        : `Cannot change status from ${from} to ${to}`,
      { from, to, allowed: STATUS_TRANSITIONS[from] },
    );
  }
  // Business rule: a rejection must tell the citizen why.
  if (to === 'rejected' && !input.remarks) {
    throw ApiError.validation([
      { field: 'body.remarks', message: 'Remarks are required when rejecting a complaint' },
    ]);
  }

  const now = new Date();
  const update: UpdateQuery<IComplaint> = {
    $set: {
      status: to,
      ...(input.remarks && {
        adminRemarks: input.remarks,
        remarksUpdatedBy: admin.id,
        remarksUpdatedAt: now,
      }),
    },
    $push: { statusHistory: historyEntry(admin, from, to, input.remarks) },
  };

  const updated = await Complaint.findOneAndUpdate({ complaintId, status: from }, update, {
    runValidators: true,
  });
  if (!updated) {
    throw ApiError.conflict(
      'This complaint was updated by someone else. Reload it and try again.',
      'STATUS_CONFLICT',
    );
  }
  return getComplaintForAdmin(complaintId);
}

/** Assign or re-assign a department. Only while the complaint is open. */
export async function assignDepartment(
  admin: AuthUser,
  complaintId: string,
  department: Department,
) {
  assertCanModify(admin);
  const updated = await Complaint.findOneAndUpdate(
    { complaintId, status: { $in: OPEN_STATUSES } },
    { $set: { assignedDepartment: department, assignedBy: admin.id, assignedAt: new Date() } },
    { runValidators: true },
  );
  if (!updated) {
    if (!(await Complaint.exists({ complaintId }))) throw ApiError.notFound('Complaint not found');
    throw ApiError.conflict(
      'Closed complaints (resolved or rejected) cannot be re-assigned',
      'COMPLAINT_CLOSED',
    );
  }
  return getComplaintForAdmin(complaintId);
}

/** Set the remarks shown to the citizen. Allowed in any status. */
export async function updateRemarks(admin: AuthUser, complaintId: string, remarks: string) {
  assertCanModify(admin);
  const updated = await Complaint.findOneAndUpdate(
    { complaintId },
    { $set: { adminRemarks: remarks, remarksUpdatedBy: admin.id, remarksUpdatedAt: new Date() } },
    { runValidators: true },
  );
  if (!updated) throw ApiError.notFound('Complaint not found');
  return getComplaintForAdmin(complaintId);
}
