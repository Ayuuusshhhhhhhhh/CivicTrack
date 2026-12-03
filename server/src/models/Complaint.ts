import { Schema, model, type Types } from 'mongoose';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_ID_PATTERN,
  COMPLAINT_STATUSES,
  DEPARTMENTS,
  type ComplaintCategory,
  type ComplaintStatus,
  type Department,
} from '../constants/complaints.js';
import { ROLES, type Role } from '../constants/roles.js';

/**
 * One entry per status change, appended in the same atomic update that
 * changes `status` (see complaint.service.ts), so the two never disagree.
 * The first entry (fromStatus: null -> pending) records the submission.
 */
export interface IStatusHistoryEntry {
  fromStatus: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  changedBy: Types.ObjectId;
  /** Snapshot of the actor's role, so the timeline still reads correctly if the user is deleted. */
  changedByRole: Role;
  remarks?: string;
  changedAt: Date;
}

export interface IComplaint {
  complaintId: string;
  citizen: Types.ObjectId;
  title: string;
  description: string;
  category: ComplaintCategory;
  address: string;
  locationDetails?: string;
  imageUrl?: string;
  imagePublicId?: string;
  status: ComplaintStatus;
  assignedDepartment: Department | null;
  assignedBy?: Types.ObjectId;
  assignedAt?: Date;
  adminRemarks?: string;
  remarksUpdatedBy?: Types.ObjectId;
  remarksUpdatedAt?: Date;
  statusHistory: IStatusHistoryEntry[];
  /**
   * Synthetic demo data (seeded, or filed by a demo account). The demo
   * admin can only see these; everyone else sees them as normal records.
   */
  isDemo: boolean;
  /** Client-generated Idempotency-Key of the request that created this complaint (internal). */
  submissionKey?: string;
  /** SHA-256 of that request's content, to detect a key reused for a different payload (internal). */
  submissionHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

const statusHistorySchema = new Schema<IStatusHistoryEntry>(
  {
    fromStatus: { type: String, enum: [...COMPLAINT_STATUSES, null], default: null },
    toStatus: { type: String, enum: COMPLAINT_STATUSES, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedByRole: { type: String, enum: ROLES, required: true },
    remarks: { type: String, trim: true, maxlength: 1000 },
    changedAt: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false },
);

const complaintSchema = new Schema<IComplaint>(
  {
    complaintId: {
      type: String,
      required: true,
      immutable: true, // can never change after creation
      match: COMPLAINT_ID_PATTERN,
    },
    citizen: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 120 },
    description: { type: String, required: true, trim: true, minlength: 20, maxlength: 2000 },
    category: { type: String, enum: COMPLAINT_CATEGORIES, required: true },
    address: { type: String, required: true, trim: true, minlength: 5, maxlength: 300 },
    locationDetails: { type: String, trim: true, maxlength: 300 },
    imageUrl: { type: String },
    imagePublicId: { type: String },
    status: { type: String, enum: COMPLAINT_STATUSES, required: true, default: 'pending' },
    assignedDepartment: { type: String, enum: [...DEPARTMENTS, null], default: null },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedAt: { type: Date },
    adminRemarks: { type: String, trim: true, maxlength: 1000 },
    remarksUpdatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    remarksUpdatedAt: { type: Date },
    statusHistory: { type: [statusHistorySchema], default: [] },
    // Idempotency bookkeeping. Never returned by the API (the serializers
    // are allowlists) and not loaded unless explicitly selected.
    isDemo: { type: Boolean, default: false, immutable: true },
    submissionKey: { type: String, select: false, immutable: true },
    submissionHash: { type: String, select: false, immutable: true },
  },
  { timestamps: true },
);

/**
 * Indexes, each matching a real query. List queries sort by
 * { <field>: dir, _id: dir } (the _id tiebreaker keeps pages stable), so
 * every sort index ends in _id; without it MongoDB must sort in memory
 * after reading every matching document. Indexes are walked in either
 * direction, so one index serves newest-first and oldest-first.
 *
 * - complaintId (unique): lookups by public ID, and the final guarantee
 *   against duplicate IDs.
 * - citizen + createdAt: "my complaints", the citizen dashboard and stats.
 * - status + createdAt: admin queue filtered by status ("oldest pending").
 * - category / assignedDepartment + createdAt: admin filters, newest first.
 * - createdAt: the unfiltered admin list, date ranges and analytics.
 * - updatedAt: "recently updated" (admin overview and sort option).
 *
 * Measured before/after on 20,000 complaints: see docs/ARCHITECTURE.md.
 */
complaintSchema.index({ complaintId: 1 }, { unique: true });
complaintSchema.index({ citizen: 1, createdAt: -1, _id: -1 });
complaintSchema.index({ status: 1, createdAt: -1, _id: -1 });
complaintSchema.index({ category: 1, createdAt: -1, _id: -1 });
complaintSchema.index({ assignedDepartment: 1, createdAt: -1, _id: -1 });
complaintSchema.index({ createdAt: -1, _id: -1 });
complaintSchema.index({ updatedAt: -1, _id: -1 });
/**
 * Idempotency: one complaint per (citizen, Idempotency-Key). This is what
 * makes two simultaneous retries of the same submission produce a single
 * complaint; the loser gets a duplicate-key error and returns the winner.
 *
 * Partial, not sparse: only documents whose submissionKey is a string are
 * indexed. Complaints created before Phase 7 (or without the header) have
 * no key and are simply not in the index, so they can never collide.
 */
/**
 * Demo admin views ({ isDemo: true }, newest first). Partial, so it only
 * holds the few synthetic records and costs nothing for real complaints.
 */
complaintSchema.index(
  { createdAt: -1, _id: -1 },
  { name: 'demo_createdAt', partialFilterExpression: { isDemo: true } },
);
complaintSchema.index(
  { citizen: 1, submissionKey: 1 },
  {
    unique: true,
    name: 'citizen_submissionKey_unique',
    partialFilterExpression: { submissionKey: { $type: 'string' } },
  },
);

export const Complaint = model<IComplaint>('Complaint', complaintSchema);
