import type { QueryFilter, Types, UpdateQuery } from 'mongoose';
import {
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
    .sort(sort)
    .skip((query.page - 1) * query.limit)
    .limit(query.limit);
  if (populate) find.populate(ADMIN_POPULATE);

  const [items, total] = await Promise.all([
    find.lean<LeanComplaint[]>(),
    Complaint.countDocuments(filter),
  ]);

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

async function findForAdmin(complaintId: string): Promise<LeanComplaint> {
  const complaint = await Complaint.findOne({ complaintId })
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
 * Create a complaint for the authenticated citizen.
 *
 * Order: check image storage, reserve ID, upload image, save. The image is
 * uploaded before saving so the complaint is never stored pointing at a
 * missing file. If saving fails, the uploaded image is deleted (best effort)
 * so we don't leave orphaned files.
 */
export async function createComplaint(
  user: AuthUser,
  input: CreateComplaintInput,
  image?: { buffer: Buffer },
): Promise<CitizenComplaint> {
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
    });
    return toCitizenComplaint(complaint.toObject() as LeanComplaint);
  } catch (err) {
    if (stored) {
      const removed = await deleteImage(stored.publicId);
      if (!removed) console.error(`[complaints] Orphaned image left behind: ${stored.publicId}`);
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
  return { items: items.map(toCitizenComplaint), meta };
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

export async function listAllComplaints(query: ListAllComplaintsQuery) {
  const filter: QueryFilter<IComplaint> = {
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
  return { items: items.map(toAdminComplaint), meta };
}

export async function getComplaintForAdmin(complaintId: string) {
  return toAdminComplaint(await findForAdmin(complaintId));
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
  const updated = await Complaint.findOneAndUpdate(
    { complaintId },
    { $set: { adminRemarks: remarks, remarksUpdatedBy: admin.id, remarksUpdatedAt: new Date() } },
    { runValidators: true },
  );
  if (!updated) throw ApiError.notFound('Complaint not found');
  return getComplaintForAdmin(complaintId);
}
