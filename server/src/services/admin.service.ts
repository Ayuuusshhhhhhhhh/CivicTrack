import type { PipelineStage } from 'mongoose';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  DEPARTMENTS,
  OPEN_STATUSES,
  type ComplaintCategory,
  type ComplaintStatus,
  type Department,
} from '../constants/complaints.js';
import { Complaint } from '../models/Complaint.js';
import type { AuthUser } from '../types/express.js';
import { adminScope } from './demo.js';
import { ApiError } from '../utils/ApiError.js';
import {
  addDays,
  daysBetween,
  mondayOnOrBefore,
  todayIn,
  zonedMidnightToUtc,
} from '../utils/timezone.js';
import { MAX_RANGE_DAYS, type AnalyticsQuery } from '../validators/admin.validators.js';

/**
 * Admin statistics and analytics, computed inside MongoDB with aggregation
 * pipelines. Only counts and durations leave the database; no complaint
 * documents are loaded into Node or sent to the browser.
 *
 * Definitions used everywhere:
 *  - open      = pending + in_progress (rejected is closed, never open)
 *  - resolution rate = resolved / total complaints (null when total is 0)
 *  - resolution time = first time the complaint reached "resolved"
 *    (from statusHistory) minus its submission time
 */

type StatusCounts = Record<ComplaintStatus, number>;

const zeroStatusCounts = (): StatusCounts =>
  Object.fromEntries(COMPLAINT_STATUSES.map((s) => [s, 0])) as StatusCounts;

/* -------------------------------------------------------------------------- */
/* GET /api/admin/stats — all-time headline numbers                             */
/* -------------------------------------------------------------------------- */

export interface AdminStats {
  total: number;
  byStatus: StatusCounts;
  open: number;
  unassignedOpen: number;
  /** resolved / total, 0..1, or null when there are no complaints. */
  resolutionRate: number | null;
}

export async function getStats(user?: Pick<AuthUser, 'isDemo'>): Promise<AdminStats> {
  const [result] = await Complaint.aggregate<{
    byStatus: { _id: ComplaintStatus; count: number }[];
    unassignedOpen: { count: number }[];
  }>([
    // Demo admins: synthetic complaints only (see services/demo.ts).
    ...(user?.isDemo ? [{ $match: adminScope(user) }] : []),
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        // `null` matches both null and a missing field.
        unassignedOpen: [
          { $match: { status: { $in: [...OPEN_STATUSES] }, assignedDepartment: null } },
          { $count: 'count' },
        ],
      },
    },
  ]);

  const byStatus = zeroStatusCounts();
  for (const row of result?.byStatus ?? []) byStatus[row._id] = row.count;
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);

  return {
    total,
    byStatus,
    open: byStatus.pending + byStatus.in_progress,
    unassignedOpen: result?.unassignedOpen[0]?.count ?? 0,
    resolutionRate: total > 0 ? byStatus.resolved / total : null,
  };
}

/* -------------------------------------------------------------------------- */
/* GET /api/admin/analytics — breakdowns for complaints submitted in a range    */
/* -------------------------------------------------------------------------- */

interface Breakdown {
  total: number;
  open: number;
  resolved: number;
  rejected: number;
}

export interface AdminAnalytics {
  range: {
    from: string; // inclusive calendar date in tz
    to: string; // inclusive calendar date in tz
    tz: string;
    bucket: 'day' | 'week';
    startUtc: string; // instant of `from` 00:00 in tz
    endUtc: string; // instant of the day after `to`, 00:00 in tz (exclusive)
  };
  totals: { submitted: number };
  byStatus: StatusCounts;
  byCategory: (Breakdown & { category: ComplaintCategory })[];
  byDepartment: (Breakdown & { department: Department | 'unassigned' })[];
  trend: { date: string; count: number }[];
  resolution: {
    count: number;
    averageHours: number | null;
    medianHours: number | null;
  };
}

/** Ranges up to ~3 months are bucketed by day, longer ones by ISO week (Mon–Sun). */
const DAY_BUCKET_MAX_DAYS = 92;

const breakdownGroup = (key: unknown) => ({
  $group: {
    _id: key,
    total: { $sum: 1 },
    open: { $sum: { $cond: [{ $in: ['$status', [...OPEN_STATUSES]] }, 1, 0] } },
    resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
    rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } },
  },
});

type BreakdownRow = Breakdown & { _id: string };

const toBreakdown = (row: BreakdownRow | undefined): Breakdown => ({
  total: row?.total ?? 0,
  open: row?.open ?? 0,
  resolved: row?.resolved ?? 0,
  rejected: row?.rejected ?? 0,
});

const HOUR_MS = 3_600_000;
const roundHours = (ms: number | null | undefined) =>
  typeof ms === 'number' ? Math.round((ms / HOUR_MS) * 10) / 10 : null;

export async function getAnalytics(
  query: AnalyticsQuery,
  user?: Pick<AuthUser, 'isDemo'>,
): Promise<AdminAnalytics> {
  const tz = query.tz;
  const to = query.to ?? todayIn(tz);
  const from = query.from ?? addDays(to, -29);
  if (from > to) {
    throw ApiError.validation([
      { field: 'query.from', message: '"from" must be on or before "to"' },
    ]);
  }
  if (daysBetween(from, to) >= MAX_RANGE_DAYS) {
    throw ApiError.validation([
      { field: 'query.from', message: `Date range can be at most ${MAX_RANGE_DAYS} days` },
    ]);
  }

  const start = zonedMidnightToUtc(from, tz);
  const end = zonedMidnightToUtc(addDays(to, 1), tz);
  const bucket: 'day' | 'week' = daysBetween(from, to) + 1 <= DAY_BUCKET_MAX_DAYS ? 'day' : 'week';

  // Bucket key = the local calendar date the bucket starts on, in the
  // admin's zone. $dateTrunc does the zone-aware truncation (and DST).
  const truncated = {
    $dateTrunc: {
      date: '$createdAt',
      unit: bucket,
      timezone: tz,
      ...(bucket === 'week' ? { startOfWeek: 'monday' } : {}),
    },
  };

  const pipeline: PipelineStage[] = [
    // Uses the { createdAt: -1 } index.
    { $match: { createdAt: { $gte: start, $lt: end }, ...adminScope(user) } },
    {
      $facet: {
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byCategory: [breakdownGroup('$category')],
        byDepartment: [breakdownGroup({ $ifNull: ['$assignedDepartment', 'unassigned'] })],
        trend: [
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: truncated, timezone: tz } },
              count: { $sum: 1 },
            },
          },
        ],
        resolution: [
          { $match: { status: 'resolved' } },
          {
            $project: {
              createdAt: 1,
              resolvedAt: {
                $min: {
                  $map: {
                    input: {
                      $filter: {
                        input: '$statusHistory',
                        cond: { $eq: ['$$this.toStatus', 'resolved'] },
                      },
                    },
                    in: '$$this.changedAt',
                  },
                },
              },
            },
          },
          { $match: { resolvedAt: { $ne: null } } },
          { $project: { ms: { $subtract: ['$resolvedAt', '$createdAt'] } } },
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              averageMs: { $avg: '$ms' },
              medianMs: { $median: { input: '$ms', method: 'approximate' } },
            },
          },
        ],
      },
    },
  ];

  const [result] = await Complaint.aggregate<{
    byStatus: { _id: ComplaintStatus; count: number }[];
    byCategory: BreakdownRow[];
    byDepartment: BreakdownRow[];
    trend: { _id: string; count: number }[];
    resolution: { count: number; averageMs: number; medianMs: number }[];
  }>(pipeline);

  const byStatus = zeroStatusCounts();
  for (const row of result?.byStatus ?? []) byStatus[row._id] = row.count;

  // Every category/department appears, including those with zero complaints.
  const categories = new Map(result?.byCategory.map((r) => [r._id, r]));
  const departments = new Map(result?.byDepartment.map((r) => [r._id, r]));

  // Fill empty buckets with 0 so the trend line is continuous.
  const counts = new Map(result?.trend.map((r) => [r._id, r.count]));
  const trend: { date: string; count: number }[] = [];
  const step = bucket === 'day' ? 1 : 7;
  for (let d = bucket === 'day' ? from : mondayOnOrBefore(from); d <= to; d = addDays(d, step)) {
    trend.push({ date: d, count: counts.get(d) ?? 0 });
  }

  const resolution = result?.resolution[0];

  return {
    range: { from, to, tz, bucket, startUtc: start.toISOString(), endUtc: end.toISOString() },
    totals: { submitted: Object.values(byStatus).reduce((a, b) => a + b, 0) },
    byStatus,
    byCategory: COMPLAINT_CATEGORIES.map((category) => ({
      category,
      ...toBreakdown(categories.get(category)),
    })).sort((a, b) => b.total - a.total),
    byDepartment: [...DEPARTMENTS, 'unassigned' as const].map((department) => ({
      department,
      ...toBreakdown(departments.get(department)),
    })),
    trend,
    resolution: {
      count: resolution?.count ?? 0,
      averageHours: roundHours(resolution?.averageMs),
      medianHours: roundHours(resolution?.medianMs),
    },
  };
}
