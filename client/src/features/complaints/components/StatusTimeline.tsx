import { Building2, Check, CircleDot, Send, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import {
  DEPARTMENT_LABELS,
  type CitizenComplaint,
  type ComplaintStatus,
  type StatusHistoryEntry,
} from '@/types/complaint';

/**
 * Complaint timeline, built only from what the API returned:
 *  - one event per statusHistory entry (submission + every status change),
 *    with its real timestamp, actor role and remarks
 *  - the department assignment as its own event type (it is NOT a status
 *    change), placed at its real assignedAt time
 * After the real events, open complaints show the stages that *could*
 * follow, drawn hollow and labelled as not yet reached. Terminal states
 * (resolved, rejected) show nothing after them, and a rejected complaint
 * never shows a Resolved step.
 */
type TimelineEvent =
  | { kind: 'status'; at: string; entry: StatusHistoryEntry }
  | { kind: 'assignment'; at: string; department: string };

const NEXT_STAGES: Record<
  ComplaintStatus,
  { status: ComplaintStatus; label: string; body: string }[]
> = {
  pending: [
    { status: 'in_progress', label: 'In progress', body: 'A municipal team starts working on it.' },
    { status: 'resolved', label: 'Resolved', body: 'The issue is fixed and the complaint closed.' },
  ],
  in_progress: [
    { status: 'resolved', label: 'Resolved', body: 'The issue is fixed and the complaint closed.' },
  ],
  resolved: [],
  rejected: [],
};

const STATUS_EVENT: Record<
  ComplaintStatus,
  { title: string; icon: LucideIcon; dot: string; ring: string }
> = {
  pending: {
    title: 'Complaint submitted',
    icon: Send,
    dot: 'bg-amber-500 text-white',
    ring: 'ring-amber-100',
  },
  in_progress: {
    title: 'Marked In Progress',
    icon: CircleDot,
    dot: 'bg-indigo-600 text-white',
    ring: 'ring-indigo-100',
  },
  resolved: {
    title: 'Resolved',
    icon: Check,
    dot: 'bg-emerald-600 text-white',
    ring: 'ring-emerald-100',
  },
  rejected: { title: 'Rejected', icon: X, dot: 'bg-rose-600 text-white', ring: 'ring-rose-100' },
};

function buildEvents(complaint: CitizenComplaint): TimelineEvent[] {
  const events: TimelineEvent[] = complaint.statusHistory.map((entry) => ({
    kind: 'status',
    at: entry.changedAt,
    entry,
  }));
  if (complaint.assignedDepartment && complaint.assignedAt) {
    events.push({
      kind: 'assignment',
      at: complaint.assignedAt,
      department: DEPARTMENT_LABELS[complaint.assignedDepartment],
    });
  }
  return events.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}

/** Optional actor identity: only present in admin responses. */
type WithActor = { changedBy?: { name?: string } | null };

/**
 * Citizen view: "You" / "Municipal team" (the citizen API sends no names).
 * Admin view (`audience="admin"`): the real names returned by the admin API.
 */
function actorLabel(entry: StatusHistoryEntry & WithActor, audience: 'citizen' | 'admin') {
  if (audience === 'admin') {
    const name = entry.changedBy?.name;
    const role = entry.changedByRole === 'citizen' ? 'citizen' : 'admin';
    return name ? `${name} (${role})` : role === 'citizen' ? 'Citizen' : 'Administrator';
  }
  return entry.changedByRole === 'citizen' ? 'You' : 'Municipal team';
}

export function StatusTimeline({
  complaint,
  audience = 'citizen',
  assignedByName,
}: {
  complaint: CitizenComplaint;
  audience?: 'citizen' | 'admin';
  /** Admin view: who made the current department assignment. */
  assignedByName?: string;
}) {
  const events = buildEvents(complaint);
  const upcoming = NEXT_STAGES[complaint.status];
  const terminal = complaint.status === 'resolved' || complaint.status === 'rejected';

  return (
    <div>
      <ol aria-label="Complaint history" className="relative">
        {events.map((event, i) => {
          const isLast = i === events.length - 1;
          const showLine = !isLast || upcoming.length > 0;
          return (
            <li
              key={`${event.kind}-${event.at}-${i}`}
              className="relative flex gap-3.5 pb-6 last:pb-0"
            >
              {showLine ? (
                <span
                  aria-hidden
                  className="absolute top-8 bottom-0 left-[13px] w-px bg-slate-200"
                />
              ) : null}
              {event.kind === 'status' ? (
                <StatusEvent
                  entry={event.entry}
                  emphasise={terminal && isLast}
                  audience={audience}
                />
              ) : (
                <AssignmentEvent
                  at={event.at}
                  department={event.department}
                  actor={
                    audience === 'admin' ? (assignedByName ?? 'Administrator') : 'Municipal team'
                  }
                />
              )}
            </li>
          );
        })}
      </ol>

      {upcoming.length > 0 ? (
        <div className="mt-6">
          <p className="mb-3 text-[11px] font-semibold tracking-[0.08em] text-slate-500 uppercase">
            Possible next steps · not yet reached
          </p>
          <ol aria-label="Possible next steps" className="relative">
            {upcoming.map((stage, i) => (
              <li key={stage.status} className="relative flex gap-3.5 pb-5 last:pb-0">
                {i < upcoming.length - 1 ? (
                  <span
                    aria-hidden
                    className="absolute top-8 bottom-0 left-[13px] border-l border-dashed border-slate-300"
                  />
                ) : null}
                <span
                  aria-hidden
                  className="bg-surface relative z-10 grid size-7 shrink-0 place-items-center rounded-full border border-dashed border-slate-300"
                >
                  <span className="size-1.5 rounded-full bg-slate-300" />
                </span>
                <div className="pt-0.5">
                  <p className="text-[13.5px] font-medium text-slate-500">{stage.label}</p>
                  <p className="text-[12.5px] text-slate-500">{stage.body}</p>
                </div>
              </li>
            ))}
          </ol>
          {complaint.status === 'pending' || complaint.status === 'in_progress' ? (
            <p className="mt-4 text-[12px] text-slate-500">
              A complaint can also be closed as Rejected, with remarks explaining why.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function StatusEvent({
  entry,
  emphasise,
  audience,
}: {
  entry: StatusHistoryEntry & WithActor;
  emphasise: boolean;
  audience: 'citizen' | 'admin';
}) {
  const meta = STATUS_EVENT[entry.toStatus];
  const Icon = meta.icon;
  const title = entry.fromStatus === null ? 'Complaint submitted' : meta.title;
  return (
    <>
      <span
        aria-hidden
        className={cn(
          'relative z-10 grid size-7 shrink-0 place-items-center rounded-full ring-4',
          meta.dot,
          meta.ring,
        )}
      >
        <Icon className="size-3.5" strokeWidth={2.5} />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className={cn('text-[14px] font-medium text-slate-900', emphasise && 'font-semibold')}>
          {title}
        </p>
        <p className="mt-0.5 text-[12.5px] text-slate-500">
          <time dateTime={entry.changedAt}>{formatDateTime(entry.changedAt)}</time>
          <span aria-hidden> · </span>
          {actorLabel(entry, audience)}
        </p>
        {entry.remarks ? (
          <blockquote className="mt-2.5 rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-700 ring-1 ring-slate-200/70 ring-inset">
            {entry.remarks}
          </blockquote>
        ) : null}
      </div>
    </>
  );
}

function AssignmentEvent({
  at,
  department,
  actor,
}: {
  at: string;
  department: string;
  actor: string;
}) {
  return (
    <>
      <span
        aria-hidden
        className="bg-surface relative z-10 grid size-7 shrink-0 place-items-center rounded-full text-indigo-600 ring-1 ring-indigo-200"
      >
        <Building2 className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[14px] text-slate-700">
          Assigned to <span className="font-medium text-slate-900">{department}</span>
        </p>
        <p className="mt-0.5 text-[12.5px] text-slate-500">
          <time dateTime={at}>{formatDateTime(at)}</time>
          <span aria-hidden> · </span>
          {actor}
        </p>
      </div>
    </>
  );
}
