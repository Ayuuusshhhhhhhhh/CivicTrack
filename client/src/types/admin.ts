import type {
  CitizenComplaint,
  CitizenComplaintSummary,
  ComplaintCategory,
  ComplaintStatus,
  Department,
  StatusHistoryEntry,
} from './complaint';

/**
 * Admin-side shapes, mirroring toAdminComplaint() and admin.service.ts on
 * the server. These are only ever returned to admins.
 */
export interface UserRef {
  id: string;
  name?: string;
  email?: string;
}

export type AdminHistoryEntry = StatusHistoryEntry & { changedBy: UserRef | null };

/** Everything the citizen sees, plus who did what. Assignable to CitizenComplaint. */
export interface AdminComplaint extends Omit<CitizenComplaint, 'statusHistory'> {
  id: string;
  citizen: UserRef | null;
  imagePublicId: string | null;
  assignedBy: UserRef | null;
  remarksUpdatedBy: UserRef | null;
  statusHistory: AdminHistoryEntry[];
}

/** A row in the admin list: the summary fields plus the citizen. */
export type AdminComplaintSummary = CitizenComplaintSummary & {
  id: string;
  citizen: UserRef | null;
};

export interface AdminStats {
  total: number;
  byStatus: Record<ComplaintStatus, number>;
  /** pending + in_progress. Rejected complaints are closed, never open. */
  open: number;
  unassignedOpen: number;
  /** resolved / total (0..1), or null when there are no complaints. */
  resolutionRate: number | null;
}

export interface Breakdown {
  total: number;
  open: number;
  resolved: number;
  rejected: number;
}

export interface AdminAnalytics {
  range: {
    from: string;
    to: string;
    tz: string;
    bucket: 'day' | 'week';
    startUtc: string;
    endUtc: string;
  };
  totals: { submitted: number };
  byStatus: Record<ComplaintStatus, number>;
  byCategory: (Breakdown & { category: ComplaintCategory })[];
  byDepartment: (Breakdown & { department: Department | 'unassigned' })[];
  trend: { date: string; count: number }[];
  resolution: { count: number; averageHours: number | null; medianHours: number | null };
}
