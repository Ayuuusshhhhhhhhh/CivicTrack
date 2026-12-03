import {
  Building2,
  CheckCircle2,
  CircleDot,
  Loader2,
  Lock,
  MessageSquareText,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { CharCount, SelectControl, TextAreaField } from '@/components/ui/FormField';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import type { AdminComplaint } from '@/types/admin';
import {
  DEPARTMENTS,
  DEPARTMENT_LABELS,
  OPEN_STATUSES,
  STATUS_LABELS,
  STATUS_TRANSITIONS,
  type ComplaintStatus,
  type Department,
} from '@/types/complaint';

/**
 * The three admin actions on one complaint. The panel never talks to the
 * API itself: it calls the `on…` handlers from the page, which own the
 * single-flight lock and decide whether a response is newer than what's
 * on screen. `busy` disables every action while any one is in flight.
 */
export type MutationKind = 'status' | 'assign' | 'remarks';

interface ManagePanelProps {
  complaint: AdminComplaint;
  /** Demo admin: show everything, change nothing. */
  readOnly?: boolean;
  busy: MutationKind | null;
  fieldError?: { kind: MutationKind; message: string } | null;
  onStatus: (status: ComplaintStatus, remarks: string) => Promise<boolean>;
  onAssign: (department: Department) => Promise<boolean>;
  onRemarks: (remarks: string) => Promise<boolean>;
}

const REMARKS_MAX = 1000;

const TARGETS: Record<
  ComplaintStatus,
  { verb: string; icon: LucideIcon; tone: string; selected: string }
> = {
  pending: { verb: 'Pending', icon: CircleDot, tone: '', selected: '' },
  in_progress: {
    verb: 'Start work',
    icon: CircleDot,
    tone: 'text-indigo-700',
    selected: 'bg-indigo-50 ring-indigo-500 text-indigo-900',
  },
  resolved: {
    verb: 'Mark resolved',
    icon: CheckCircle2,
    tone: 'text-emerald-700',
    selected: 'bg-emerald-50 ring-emerald-500 text-emerald-900',
  },
  rejected: {
    verb: 'Reject',
    icon: XCircle,
    tone: 'text-rose-700',
    selected: 'bg-rose-50 ring-rose-500 text-rose-900',
  },
};

const isTerminal = (s: ComplaintStatus) => s === 'resolved' || s === 'rejected';

export function ManagePanel(props: ManagePanelProps) {
  return (
    <section
      aria-labelledby="manage-title"
      className="bg-surface shadow-card overflow-hidden rounded-2xl ring-1 ring-slate-200/80"
    >
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-5 py-3.5">
        <h2 id="manage-title" className="text-[14px] font-semibold text-slate-900">
          Manage complaint
        </h2>
        {props.busy ? (
          <span className="flex items-center gap-1.5 text-[12px] text-slate-500" role="status">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…
          </span>
        ) : null}
      </div>
      {props.readOnly ? (
        <p className="flex items-start gap-2 border-b border-slate-100 bg-amber-50 px-5 py-3 text-[12.5px] leading-relaxed text-amber-900">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Read-only demo: you can explore every option, but changes are turned off.
        </p>
      ) : null}
      {/* A disabled fieldset disables every control inside it (the server
          refuses demo changes regardless). */}
      <fieldset disabled={props.readOnly} className="m-0 min-w-0 border-0 p-0">
        <div className="divide-y divide-slate-100">
          <StatusSection {...props} />
          <DepartmentSection {...props} />
          {/* Remount when the stored remarks change, so the editor shows the latest text. */}
          <RemarksSection key={props.complaint.remarksUpdatedAt ?? 'none'} {...props} />
        </div>
      </fieldset>
    </section>
  );
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="p-5">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
        <Icon className="size-4 text-slate-400" aria-hidden />
        {title}
      </h3>
      <div className="mt-3.5">{children}</div>
    </div>
  );
}

function StatusSection({ complaint, busy, fieldError, onStatus }: ManagePanelProps) {
  const allowed = STATUS_TRANSITIONS[complaint.status];
  const [target, setTarget] = useState<ComplaintStatus | null>(null);
  const [remarks, setRemarks] = useState('');
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const groupName = useId();

  // A target from before a status change may no longer be allowed.
  const activeTarget = target && allowed.includes(target) ? target : null;
  const trimmed = remarks.trim();
  const clientError =
    activeTarget === 'rejected' && !trimmed
      ? 'Remarks are required when rejecting a complaint. Tell the citizen why.'
      : trimmed.length > REMARKS_MAX
        ? `Remarks must be at most ${REMARKS_MAX} characters`
        : undefined;
  const serverError = fieldError?.kind === 'status' ? fieldError.message : undefined;

  async function send() {
    if (!activeTarget) return;
    const ok = await onStatus(activeTarget, trimmed);
    setConfirming(false);
    if (ok) {
      setTarget(null);
      setRemarks('');
      setTouched(false);
    }
  }

  function apply() {
    setTouched(true);
    if (!activeTarget || clientError) return;
    // Resolved and Rejected are final: confirm before sending.
    if (isTerminal(activeTarget)) setConfirming(true);
    else void send();
  }

  if (allowed.length === 0) {
    return (
      <Section icon={Lock} title="Status">
        <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70 ring-inset">
          <StatusBadge status={complaint.status} />
          <p className="text-[13px] leading-relaxed text-slate-600">
            This complaint is closed. Its status can no longer change.
          </p>
        </div>
      </Section>
    );
  }

  return (
    <Section icon={CircleDot} title="Status">
      <p className="text-[12.5px] text-slate-500">
        Currently <StatusBadge status={complaint.status} className="mx-0.5 align-middle" />. Choose
        the next step:
      </p>
      <div role="radiogroup" aria-label="Next status" className="mt-3 grid gap-2">
        {allowed.map((status) => {
          const meta = TARGETS[status];
          const Icon = meta.icon;
          const selected = activeTarget === status;
          return (
            <label
              key={status}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 ring-1 transition-colors ring-inset has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-indigo-500',
                selected ? meta.selected : 'ring-slate-200 hover:bg-slate-50',
                busy && 'pointer-events-none opacity-60',
              )}
            >
              <input
                type="radio"
                name={groupName}
                value={status}
                checked={selected}
                onChange={() => setTarget(status)}
                disabled={busy !== null}
                className="sr-only"
              />
              <Icon className={cn('size-4', meta.tone)} aria-hidden />
              <span className="flex-1 text-[13.5px] font-medium">{meta.verb}</span>
              <span className="text-[11.5px] text-slate-500">→ {STATUS_LABELS[status]}</span>
            </label>
          );
        })}
      </div>

      {activeTarget ? (
        <div className="animate-slide-up mt-4 space-y-3">
          <TextAreaField
            label={activeTarget === 'rejected' ? 'Reason for rejection' : 'Remarks for the citizen'}
            optional={activeTarget !== 'rejected'}
            name="statusRemarks"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            onBlur={() => setTouched(true)}
            placeholder={
              activeTarget === 'rejected'
                ? 'e.g. Duplicate of CIV-2026-000123, already being handled.'
                : 'e.g. Crew scheduled for Monday morning.'
            }
            className="min-h-24"
            error={(touched ? clientError : undefined) ?? serverError}
            hint="Saved in the complaint history and shown to the citizen."
            aside={<CharCount value={remarks} max={REMARKS_MAX} />}
            disabled={busy !== null}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-lg"
              onClick={() => setTarget(null)}
              disabled={busy !== null}
            >
              Cancel
            </Button>
            <Button
              variant="light"
              size="sm"
              className={cn(
                'rounded-lg',
                activeTarget === 'rejected' && 'bg-rose-600 hover:bg-rose-700',
              )}
              onClick={apply}
              loading={busy === 'status'}
              loadingText="Updating…"
              disabled={busy !== null}
            >
              {TARGETS[activeTarget].verb}
            </Button>
          </div>
        </div>
      ) : null}

      <Dialog
        open={confirming}
        onClose={() => busy === null && setConfirming(false)}
        title={
          activeTarget === 'rejected'
            ? 'Reject this complaint?'
            : 'Mark this complaint as resolved?'
        }
        description={
          <>
            <span className="font-mono">{complaint.complaintId}</span> will be closed as{' '}
            <strong>{activeTarget ? STATUS_LABELS[activeTarget] : ''}</strong>. This is final: the
            status can't be changed afterwards. The citizen will see this update
            {trimmed ? ' and your remarks' : ''}.
          </>
        }
      >
        {trimmed ? (
          <blockquote className="mt-4 rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] text-slate-700 ring-1 ring-slate-200 ring-inset">
            {trimmed}
          </blockquote>
        ) : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            className="rounded-lg"
            onClick={() => setConfirming(false)}
            disabled={busy !== null}
          >
            Go back
          </Button>
          <Button
            variant="light"
            className={cn(
              'rounded-lg',
              activeTarget === 'rejected'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-700 hover:bg-emerald-800',
            )}
            onClick={() => void send()}
            loading={busy === 'status'}
            loadingText="Updating…"
          >
            {activeTarget === 'rejected' ? 'Reject complaint' : 'Mark resolved'}
          </Button>
        </div>
      </Dialog>
    </Section>
  );
}

function DepartmentSection({ complaint, busy, fieldError, onAssign }: ManagePanelProps) {
  const [choice, setChoice] = useState<Department | ''>('');
  const current = complaint.assignedDepartment;
  const selected = choice || current || '';
  const closed = !OPEN_STATUSES.includes(complaint.status);
  const unchanged = !selected || selected === current;
  const serverError = fieldError?.kind === 'assign' ? fieldError.message : undefined;

  return (
    <Section icon={Building2} title="Department">
      {closed ? (
        <p className="text-[13px] text-slate-600">
          {current ? DEPARTMENT_LABELS[current] : 'Not assigned'}
          <span className="block text-[12px] text-slate-500">
            Closed complaints can't be reassigned.
          </span>
        </p>
      ) : (
        <div className="space-y-2.5">
          <div className="flex gap-2">
            <SelectControl
              aria-label="Department"
              value={selected}
              onChange={(e) => setChoice(e.target.value as Department)}
              disabled={busy !== null}
              wrapperClassName="flex-1"
            >
              <option value="" disabled>
                Choose a department…
              </option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {DEPARTMENT_LABELS[d]}
                </option>
              ))}
            </SelectControl>
            <Button
              variant="light"
              size="sm"
              className="h-10 rounded-lg"
              disabled={busy !== null || unchanged}
              loading={busy === 'assign'}
              loadingText="Saving…"
              onClick={async () => {
                if (selected && (await onAssign(selected))) setChoice('');
              }}
            >
              {current ? 'Reassign' : 'Assign'}
            </Button>
          </div>
          {serverError ? (
            <p role="alert" className="text-xs text-rose-600">
              {serverError}
            </p>
          ) : null}
        </div>
      )}
      {current && complaint.assignedAt ? (
        <p className="mt-2.5 text-[12px] text-slate-500">
          Assigned by {complaint.assignedBy?.name ?? 'an administrator'} ·{' '}
          <time dateTime={complaint.assignedAt}>{formatDateTime(complaint.assignedAt)}</time>
        </p>
      ) : null}
    </Section>
  );
}

function RemarksSection({ complaint, busy, fieldError, onRemarks }: ManagePanelProps) {
  const [draft, setDraft] = useState(complaint.adminRemarks ?? '');
  const trimmed = draft.trim();
  const unchanged = trimmed === (complaint.adminRemarks ?? '');
  const clientError =
    trimmed.length > REMARKS_MAX ? `Remarks must be at most ${REMARKS_MAX} characters` : undefined;
  const serverError = fieldError?.kind === 'remarks' ? fieldError.message : undefined;

  return (
    <Section icon={MessageSquareText} title="Latest update for the citizen">
      <TextAreaField
        label="Remarks"
        name="adminRemarks"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="A short public note on progress, shown on the citizen's complaint page."
        className="min-h-24"
        error={clientError ?? serverError}
        aside={<CharCount value={draft} max={REMARKS_MAX} />}
        disabled={busy !== null}
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="min-w-0 text-[12px] text-slate-500">
          {complaint.remarksUpdatedAt ? (
            <>
              Updated by {complaint.remarksUpdatedBy?.name ?? 'an administrator'} ·{' '}
              <time dateTime={complaint.remarksUpdatedAt}>
                {formatDateTime(complaint.remarksUpdatedAt)}
              </time>
            </>
          ) : (
            'No remarks yet.'
          )}
        </p>
        <Button
          variant="light"
          size="sm"
          className="shrink-0 rounded-lg"
          disabled={busy !== null || unchanged || !trimmed || Boolean(clientError)}
          loading={busy === 'remarks'}
          loadingText="Saving…"
          onClick={() => void onRemarks(trimmed)}
        >
          Save remarks
        </Button>
      </div>
    </Section>
  );
}
