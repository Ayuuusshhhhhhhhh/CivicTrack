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

/** Platform facts used on the landing page. Counted from the maps above, not invented. */
export const PLATFORM_FACTS = {
  categories: Object.keys(CATEGORY_LABELS).length,
  departments: Object.keys(DEPARTMENT_LABELS).length,
  statuses: Object.keys(STATUS_LABELS).length,
} as const;
