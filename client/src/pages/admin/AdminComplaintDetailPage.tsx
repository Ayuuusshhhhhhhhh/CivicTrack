import { AxiosError } from 'axios';
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  ExternalLink,
  Mail,
  MapPin,
  MapPinOff,
  Maximize2,
  RefreshCw,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { assignDepartment, updateRemarks, updateStatus } from '@/features/admin/adminApi';
import { ManagePanel, type MutationKind } from '@/features/admin/components/ManagePanel';
import { useAdminComplaint } from '@/features/admin/hooks';
import { CategoryIcon } from '@/features/complaints/components/CategoryIcon';
import { StatusTimeline } from '@/features/complaints/components/StatusTimeline';
import { cloudinaryVariant } from '@/features/complaints/imageFile';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { getErrorMessage, getFieldErrors, type ApiFailure } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative } from '@/lib/format';
import type { AdminComplaint } from '@/types/admin';
import {
  CATEGORY_LABELS,
  DEPARTMENT_LABELS,
  STATUS_LABELS,
  type ComplaintStatus,
  type Department,
} from '@/types/complaint';

/** Pick whichever copy of the complaint is newer (by the server's updatedAt). */
function newest(
  a: AdminComplaint | undefined,
  b: AdminComplaint | null,
): AdminComplaint | undefined {
  if (!a) return b ?? undefined;
  if (!b || b.complaintId !== a.complaintId) return a;
  return new Date(b.updatedAt).getTime() >= new Date(a.updatedAt).getTime() ? b : a;
}

const errorCode = (error: unknown) =>
  error instanceof AxiosError
    ? (error.response?.data as ApiFailure | undefined)?.error?.code
    : undefined;

export default function AdminComplaintDetailPage() {
  const { complaintId = '' } = useParams();
  const id = complaintId.toUpperCase();
  const location = useLocation();
  const toast = useToast();
  const query = useAdminComplaint(id);
  useDocumentMeta(`${id} · CivicTrack admin`, 'light');
  const { user } = useAuth();

  /**
   * Mutation state.
   * - `latest` holds the complaint returned by the most recent successful
   *   action. The page shows whichever of `latest` and the fetched copy has
   *   the newer `updatedAt`, so an older response (or a slow refetch) can
   *   never overwrite newer data on screen.
   * - `inFlight` is a synchronous single-flight lock: while one action is
   *   being saved, others are refused (and the buttons are disabled).
   */
  const [latest, setLatest] = useState<AdminComplaint | null>(null);
  const [busy, setBusy] = useState<MutationKind | null>(null);
  const [fieldError, setFieldError] = useState<{ kind: MutationKind; message: string } | null>(
    null,
  );
  const [notice, setNotice] = useState<{ tone: 'warning' | 'error'; message: string } | null>(null);
  const inFlight = useRef(false);

  // While a refetch runs, `query.data` still holds the last good copy, so the
  // page stays on screen. Ignore it if it belongs to a different ID.
  const fetched = query.data?.complaintId === id ? query.data : undefined;
  const complaint = newest(fetched, latest?.complaintId === id ? latest : null);

  async function run(kind: MutationKind, action: () => Promise<AdminComplaint>, success: string) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(kind);
    setFieldError(null);
    setNotice(null);
    try {
      const next = await action();
      setLatest((prev) => newest(next, prev) ?? next);
      toast.show({ tone: 'success', title: success });
      return true;
    } catch (error) {
      handleError(kind, error);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  function handleError(kind: MutationKind, error: unknown) {
    const code = errorCode(error);
    if (error instanceof AxiosError && !error.response) {
      // We can't tell whether the change was saved. Don't retry; let the admin reload.
      setNotice({
        tone: 'error',
        message:
          "The connection failed, so we couldn't confirm the update. Reload to see the current state before trying again.",
      });
      return;
    }
    switch (code) {
      case 'STATUS_CONFLICT':
      case 'INVALID_STATUS_TRANSITION':
      case 'COMPLAINT_CLOSED':
        // Someone else changed it first. Fetch the latest version.
        setNotice({
          tone: 'warning',
          message: `This complaint was changed by someone else (${getErrorMessage(error)}). The latest version is shown below.`,
        });
        setLatest(null);
        query.retry();
        return;
      case 'VALIDATION_ERROR': {
        const fields = getFieldErrors(error);
        setFieldError({
          kind,
          message: fields.remarks ?? fields.department ?? fields.status ?? getErrorMessage(error),
        });
        return;
      }
      case 'NOT_FOUND':
        setNotice({ tone: 'error', message: 'This complaint no longer exists.' });
        return;
      default:
        setNotice({ tone: 'error', message: getErrorMessage(error) });
    }
  }

  const back = (() => {
    const from = (location.state as { from?: unknown } | null)?.from;
    if (typeof from === 'string' && from.startsWith('/admin')) {
      return { to: from, label: from === '/admin' ? 'Back to overview' : 'Back to complaints' };
    }
    return { to: '/admin/complaints', label: 'Back to complaints' };
  })();
  const backLink = (
    <Link
      to={back.to}
      className="inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-slate-600 transition-colors hover:text-slate-900"
    >
      <ArrowLeft className="size-4" aria-hidden /> {back.label}
    </Link>
  );

  if (query.notFound) {
    return (
      <div className="space-y-6">
        {backLink}
        <div className="bg-surface shadow-card rounded-2xl ring-1 ring-slate-200/80">
          <EmptyState
            icon={MapPinOff}
            title="Complaint not found"
            description={
              <>
                There's no complaint with the ID{' '}
                <span className="font-mono text-slate-700">{id}</span>.
              </>
            }
            action={
              <ButtonLink to="/admin/complaints" variant="light" className="rounded-lg">
                All complaints
              </ButtonLink>
            }
          />
        </div>
      </div>
    );
  }
  if (query.status === 'error' && !complaint) {
    return (
      <div className="space-y-6">
        {backLink}
        <ErrorState
          title="Couldn't load this complaint"
          message={getErrorMessage(query.error)}
          onRetry={query.retry}
        />
      </div>
    );
  }
  if (!complaint) return <DetailSkeleton backLink={backLink} />;

  return (
    <article className="space-y-6" aria-labelledby="complaint-title">
      {backLink}

      <header className="animate-slide-up">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-[13px] font-medium text-slate-600">
            {complaint.complaintId}
          </span>
          <CopyButton value={complaint.complaintId} label="Copy ID" />
        </div>
        <div className="mt-1.5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <h1
            id="complaint-title"
            className="text-brand-950 text-[1.55rem] leading-tight font-semibold tracking-[-0.025em] text-balance sm:text-[1.75rem]"
          >
            {complaint.title}
          </h1>
          <StatusBadge status={complaint.status} className="self-start px-3 py-1 text-[13px]" />
        </div>
        <p className="mt-2 text-[13.5px] text-slate-600">
          Submitted{' '}
          <time dateTime={complaint.createdAt}>{formatDateTime(complaint.createdAt)}</time>
          <span aria-hidden> · </span>Last updated {formatRelative(complaint.updatedAt)}
        </p>
      </header>

      {notice ? (
        <div
          role="alert"
          className={cn(
            'flex flex-col gap-3 rounded-xl p-4 text-sm ring-1 ring-inset sm:flex-row sm:items-center',
            notice.tone === 'warning'
              ? 'bg-amber-50 text-amber-900 ring-amber-200'
              : 'bg-rose-50 text-rose-900 ring-rose-200',
          )}
        >
          <p className="flex-1">{notice.message}</p>
          <Button
            variant="outline"
            size="sm"
            className="h-8 shrink-0 rounded-lg"
            iconRight={<RefreshCw className="size-3.5" aria-hidden />}
            onClick={() => {
              setNotice(null);
              setLatest(null);
              query.retry();
            }}
          >
            Reload
          </Button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-6">
          <Card title="Details">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Fact label="Citizen" icon={UserRound}>
                {complaint.citizen?.name ?? 'Deleted account'}
                {complaint.citizen?.email ? (
                  <a
                    href={`mailto:${complaint.citizen.email}`}
                    className="mt-0.5 flex min-w-0 items-start gap-1 text-[13px] font-normal text-indigo-700 hover:text-indigo-800"
                  >
                    <Mail className="mt-[3px] size-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 break-all">{complaint.citizen.email}</span>
                  </a>
                ) : null}
              </Fact>
              <Fact label="Category">
                <span className="flex items-center gap-2">
                  <CategoryIcon category={complaint.category} size="sm" />
                  {CATEGORY_LABELS[complaint.category]}
                </span>
              </Fact>
              <Fact label="Address" icon={MapPin} wide>
                {complaint.address}
                {complaint.locationDetails ? (
                  <span className="mt-1 block text-[13px] font-normal text-slate-500">
                    {complaint.locationDetails}
                  </span>
                ) : null}
              </Fact>
              <Fact label="Department" icon={Building2}>
                {complaint.assignedDepartment ? (
                  DEPARTMENT_LABELS[complaint.assignedDepartment]
                ) : (
                  <span className="text-slate-500">Not assigned</span>
                )}
              </Fact>
              <Fact label="Submitted" icon={CalendarDays}>
                {formatDateTime(complaint.createdAt)}
              </Fact>
            </dl>
            <div className="mt-6 border-t border-slate-100 pt-5">
              <h3 className="text-[12px] font-semibold tracking-[0.06em] text-slate-500 uppercase">
                Description
              </h3>
              <p className="mt-2 text-[14.5px] leading-relaxed whitespace-pre-line text-slate-700">
                {complaint.description}
              </p>
            </div>
          </Card>

          {complaint.imageUrl ? (
            <PhotoCard complaint={complaint} imageUrl={complaint.imageUrl} />
          ) : null}

          <Card title="History">
            <StatusTimeline
              complaint={complaint}
              audience="admin"
              assignedByName={complaint.assignedBy?.name}
            />
          </Card>
        </div>

        <div className="order-first lg:order-none">
          <div className="lg:sticky lg:top-6">
            <ManagePanel
              complaint={complaint}
              readOnly={user?.isDemo === true}
              busy={busy}
              fieldError={fieldError}
              onStatus={(status: ComplaintStatus, remarks: string) =>
                run(
                  'status',
                  () =>
                    updateStatus(complaint.complaintId, {
                      status,
                      ...(remarks ? { remarks } : {}),
                    }),
                  `Status changed to ${STATUS_LABELS[status]}`,
                )
              }
              onAssign={(department: Department) =>
                run(
                  'assign',
                  () => assignDepartment(complaint.complaintId, department),
                  `Assigned to ${DEPARTMENT_LABELS[department]}`,
                )
              }
              onRemarks={(remarks: string) =>
                run('remarks', () => updateRemarks(complaint.complaintId, remarks), 'Remarks saved')
              }
            />
          </div>
        </div>
      </div>
    </article>
  );
}

function PhotoCard({ complaint, imageUrl }: { complaint: AdminComplaint; imageUrl: string }) {
  const [open, setOpen] = useState(false);
  const alt = `Photo submitted with complaint ${complaint.complaintId}: ${complaint.title}`;
  return (
    <Card
      title="Photo"
      action={
        <a
          href={imageUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-indigo-700 hover:text-indigo-800"
        >
          Open original <ExternalLink className="size-3.5" aria-hidden />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      }
    >
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative block w-full overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200"
        aria-label="View photo full size"
      >
        <img
          src={cloudinaryVariant(imageUrl, 1200)}
          alt={alt}
          loading="lazy"
          className="max-h-[26rem] w-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
        />
        <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-[12px] font-medium text-white backdrop-blur-sm">
          <Maximize2 className="size-3.5" aria-hidden /> View full size
        </span>
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Complaint photo"
        hideTitle
        variant="media"
      >
        <img
          src={cloudinaryVariant(imageUrl, 2000)}
          alt={alt}
          className="shadow-overlay mx-auto max-h-[86dvh] w-auto rounded-xl bg-slate-900 object-contain"
        />
      </Dialog>
    </Card>
  );
}

function Card({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="bg-surface shadow-card rounded-2xl ring-1 ring-slate-200/80">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <h2 className="text-[14px] font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Fact({
  label,
  icon: Icon,
  wide,
  children,
}: {
  label: string;
  icon?: LucideIcon;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn(wide && 'sm:col-span-2')}>
      <dt className="flex items-center gap-1.5 text-[12px] text-slate-500">
        {Icon ? <Icon className="size-3.5 text-slate-400" aria-hidden /> : null}
        {label}
      </dt>
      <dd className="mt-1 text-[14px] font-medium text-slate-900">{children}</dd>
    </div>
  );
}

function DetailSkeleton({ backLink }: { backLink: ReactNode }) {
  return (
    <div className="space-y-6" aria-busy="true">
      {backLink}
      <span className="sr-only" role="status">
        Loading complaint
      </span>
      <div className="space-y-3">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-2/3 max-w-lg" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
