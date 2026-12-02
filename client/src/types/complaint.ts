/**
 * Complaint vocabularies, mirroring server/src/constants/complaints.ts.
 * The API stores lowercase codes; these maps provide the display labels.
 */

export type ComplaintStatus = 'pending' | 'in_progress' | 'resolved' | 'rejected';

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

export type ComplaintCategory =
  'pothole' | 'garbage' | 'streetlight' | 'water_leakage' | 'drainage' | 'road_damage' | 'other';

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  pothole: 'Pothole',
  garbage: 'Garbage',
  streetlight: 'Streetlight',
  water_leakage: 'Water Leakage',
  drainage: 'Drainage',
  road_damage: 'Road Damage',
  other: 'Other',
};

export type Department =
  | 'roads_infrastructure'
  | 'sanitation'
  | 'electrical'
  | 'water_supply'
  | 'drainage'
  | 'general_administration';

export const DEPARTMENT_LABELS: Record<Department, string> = {
  roads_infrastructure: 'Roads and Infrastructure',
  sanitation: 'Sanitation',
  electrical: 'Electrical',
  water_supply: 'Water Supply',
  drainage: 'Drainage',
  general_administration: 'General Administration',
};

export const COMPLAINT_STATUSES = Object.keys(STATUS_LABELS) as ComplaintStatus[];
export const COMPLAINT_CATEGORIES = Object.keys(CATEGORY_LABELS) as ComplaintCategory[];

/**
 * Shapes returned by the citizen endpoints, mirroring toCitizenComplaint()
 * in server/src/services/complaint.service.ts. Dates arrive as ISO strings.
 * There are deliberately no internal IDs or admin identities here: the
 * server never sends them to citizens.
 */
export interface StatusHistoryEntry {
  fromStatus: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  changedByRole: 'citizen' | 'admin';
  remarks: string | null;
  changedAt: string;
}

export interface CitizenComplaint {
  complaintId: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  address: string;
  locationDetails: string | null;
  imageUrl: string | null;
  status: ComplaintStatus;
  assignedDepartment: Department | null;
  assignedAt: string | null;
  adminRemarks: string | null;
  remarksUpdatedAt: string | null;
  statusHistory: StatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

/**
 * A row in a list response. Lists omit the description and the status
 * history (not shown in lists, and the bulk of each record); open the
 * complaint to get the full CitizenComplaint.
 */
export type CitizenComplaintSummary = Omit<CitizenComplaint, 'description' | 'statusHistory'>;

/** Exactly what the create endpoint accepts. No status, citizen or admin fields. */
export interface CreateComplaintPayload {
  title: string;
  description: string;
  category: ComplaintCategory;
  address: string;
  locationDetails?: string;
}

export const DEPARTMENTS = Object.keys(DEPARTMENT_LABELS) as Department[];

/**
 * Mirrors STATUS_TRANSITIONS in server/src/constants/complaints.ts. The UI
 * only offers these moves; the server enforces them regardless.
 */
export const STATUS_TRANSITIONS: Record<ComplaintStatus, readonly ComplaintStatus[]> = {
  pending: ['in_progress', 'rejected'],
  in_progress: ['resolved', 'rejected'],
  resolved: [],
  rejected: [],
};

export const OPEN_STATUSES: readonly ComplaintStatus[] = ['pending', 'in_progress'];

/** UI sort options, mapped to the API's sortBy + order. */
export const SORT_OPTIONS = {
  newest: { label: 'Newest first', sortBy: 'createdAt', order: 'desc' },
  oldest: { label: 'Oldest first', sortBy: 'createdAt', order: 'asc' },
  updated: { label: 'Recently updated', sortBy: 'updatedAt', order: 'desc' },
} as const;
export type SortKey = keyof typeof SORT_OPTIONS;

export interface ListMyComplaintsParams {
  page?: number;
  limit?: number;
  status?: ComplaintStatus;
  category?: ComplaintCategory;
  search?: string;
  sort?: SortKey;
}

/** Platform facts used on the landing page. Counted from the maps above, not invented. */
export const PLATFORM_FACTS = {
  categories: Object.keys(CATEGORY_LABELS).length,
  departments: Object.keys(DEPARTMENT_LABELS).length,
  statuses: Object.keys(STATUS_LABELS).length,
} as const;
