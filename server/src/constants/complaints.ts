/**
 * Complaint vocabularies. These are stored as stable lowercase codes; the
 * frontend maps them to display labels, so a label can be reworded without a
 * database migration. The `*_LABELS` maps are the canonical English labels.
 */

export const COMPLAINT_CATEGORIES = [
  'pothole',
  'garbage',
  'streetlight',
  'water_leakage',
  'drainage',
  'road_damage',
  'other',
] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  pothole: 'Pothole',
  garbage: 'Garbage',
  streetlight: 'Streetlight',
  water_leakage: 'Water Leakage',
  drainage: 'Drainage',
  road_damage: 'Road Damage',
  other: 'Other',
};

export const COMPLAINT_STATUSES = ['pending', 'in_progress', 'resolved', 'rejected'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

export const DEPARTMENTS = [
  'roads_infrastructure',
  'sanitation',
  'electrical',
  'water_supply',
  'drainage',
  'general_administration',
] as const;
export type Department = (typeof DEPARTMENTS)[number];

export const DEPARTMENT_LABELS: Record<Department, string> = {
  roads_infrastructure: 'Roads and Infrastructure',
  sanitation: 'Sanitation',
  electrical: 'Electrical',
  water_supply: 'Water Supply',
  drainage: 'Drainage',
  general_administration: 'General Administration',
};

/**
 * The complaint lifecycle as data. The service checks every status change
 * against this table, so adding a transition later is a one-line change.
 *
 *   pending ──▶ in_progress ──▶ resolved
 *      │             │
 *      └──────┬──────┘
 *             ▼
 *          rejected
 *
 * resolved and rejected are final: nothing leaves them.
 */
export const STATUS_TRANSITIONS: Record<ComplaintStatus, readonly ComplaintStatus[]> = {
  pending: ['in_progress', 'rejected'],
  in_progress: ['resolved', 'rejected'],
  resolved: [],
  rejected: [],
};

/** Open complaints can still be worked on (assigned, re-assigned). */
export const OPEN_STATUSES: readonly ComplaintStatus[] = ['pending', 'in_progress'];

export function canTransition(from: ComplaintStatus, to: ComplaintStatus): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}

/** Format: CIV-<year>-<6-digit sequence>, e.g. CIV-2026-000001. */
export const COMPLAINT_ID_PATTERN = /^CIV-\d{4}-\d{6,}$/;
