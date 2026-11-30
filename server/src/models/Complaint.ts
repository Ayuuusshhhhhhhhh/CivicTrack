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
  },
  { timestamps: true },
);

/**
 * Indexes, each matching a real query:
 * - complaintId (unique): lookups by public ID, and the final guarantee
 *   against duplicate IDs.
 * - citizen + createdAt: "my complaints, newest first", the citizen dashboard.
 * - status + createdAt: admin queue filtered by status.
 * - category, assignedDepartment, createdAt: admin filters and date ranges.
 */
complaintSchema.index({ complaintId: 1 }, { unique: true });
complaintSchema.index({ citizen: 1, createdAt: -1 });
complaintSchema.index({ status: 1, createdAt: -1 });
complaintSchema.index({ category: 1 });
complaintSchema.index({ assignedDepartment: 1 });
complaintSchema.index({ createdAt: -1 });

export const Complaint = model<IComplaint>('Complaint', complaintSchema);
