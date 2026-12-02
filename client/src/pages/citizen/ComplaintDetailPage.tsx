import {
  ArrowLeft,
  Building2,
  CalendarDays,
  ExternalLink,
  Maximize2,
  MapPin,
  MapPinOff,
  MessageSquareText,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ButtonLink } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CategoryIcon } from '@/features/complaints/components/CategoryIcon';
import { StatusTimeline } from '@/features/complaints/components/StatusTimeline';
import { useMyComplaint } from '@/features/complaints/hooks';
import { cloudinaryVariant } from '@/features/complaints/imageFile';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelative } from '@/lib/format';
import {
  CATEGORY_LABELS,
  DEPARTMENT_LABELS,
  type CitizenComplaint,
  type ComplaintStatus,
} from '@/types/complaint';

/** "Back" returns to the exact list view (filters + page) the user came from. */
function useBackTarget() {
  const location = useLocation();
  const from = (location.state as { from?: unknown } | null)?.from;
  if (typeof from === 'string' && from.startsWith('/dashboard')) {
    return {
      to: from,
      label: from === '/dashboard' ? 'Back to overview' : 'Back to my complaints',
    };
  }
  return { to: '/dashboard/complaints', label: 'Back to my complaints' };
}

export default function ComplaintDetailPage() {
  const { complaintId = '' } = useParams();
  const id = complaintId.toUpperCase();
  const back = useBackTarget();
  const query = useMyComplaint(id);
  useDocumentMeta(`${id} · CivicTrack`, 'light');

  const backLink = (
    <Link
      to={back.to}
      className="inline-flex items-center gap-1.5 rounded-md text-[13px] font-medium text-slate-600 transition-colors hover:text-slate-900"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {back.label}
    </Link>
  );

  if (query.notFound) {
    return (
      <div className="space-y-6">
        {backLink}
        <div className="bg-surface shadow-card rounded-2xl ring-1 ring-slate-200/80">
          <EmptyState
            icon={MapPinOff}
            title="We couldn't find this complaint"
            description={
              <>
                There's no complaint <span className="font-mono text-slate-700">{id}</span> in your
                account. Check the ID, or find it in your complaints list.
              </>
            }
            action={
              <ButtonLink to="/dashboard/complaints" variant="light" className="rounded-lg">
                Go to my complaints
              </ButtonLink>
            }
          />
        </div>
      </div>
    );
  }

  if (query.status === 'error') {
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

  // `data` may still hold the previous complaint while a new ID loads.
  const complaint = query.status === 'success' ? query.data : undefined;
  if (!complaint) return <DetailSkeleton backLink={backLink} />;

  return <ComplaintDetail complaint={complaint} backLink={backLink} />;
}

const STATUS_SUMMARY: Record<ComplaintStatus, { title: string; body: string; tone: string }> = {
  pending: {
    title: 'Waiting for review',
    body: 'Your complaint has been received and is waiting for the municipal team to review it.',
    tone: 'border-amber-200 bg-amber-50/60',
  },
  in_progress: {
    title: 'Being worked on',
    body: 'A municipal team has started working on this issue.',
    tone: 'border-indigo-200 bg-indigo-50/60',
  },
  resolved: {
    title: 'Resolved',
    body: 'The municipal team marked this issue as fixed. This complaint is closed.',
    tone: 'border-emerald-200 bg-emerald-50/60',
  },
  rejected: {
    title: 'Rejected',
    body: 'The municipal team closed this complaint without action. See their remarks for the reason.',
    tone: 'border-rose-200 bg-rose-50/60',
  },
};

function ComplaintDetail({
  complaint,
  backLink,
}: {
  complaint: CitizenComplaint;
  backLink: ReactNode;
}) {
  const summary = STATUS_SUMMARY[complaint.status];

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
          <span aria-hidden> · </span>
          Last updated {formatRelative(complaint.updatedAt)}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card title="Details">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Fact label="Category">
                <span className="flex items-center gap-2">
                  <CategoryIcon category={complaint.category} size="sm" />
                  {CATEGORY_LABELS[complaint.category]}
                </span>
              </Fact>
              <Fact label="Department" icon={Building2}>
                {complaint.assignedDepartment ? (
                  DEPARTMENT_LABELS[complaint.assignedDepartment]
                ) : (
                  <span className="text-slate-500">Not assigned yet</span>
                )}
              </Fact>
              <Fact label="Address" icon={MapPin} wide>
                {complaint.address}
                {complaint.locationDetails ? (
                  <span className="mt-1 block text-[13px] font-normal text-slate-500">
                    {complaint.locationDetails}
                  </span>
                ) : null}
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
        </div>

        {/* On phones the tracking column comes first: status is what people open this page for. */}
        <div className="order-first space-y-6 lg:order-none">
          <section
            aria-label="Current status"
            className={cn('rounded-2xl border p-5', summary.tone)}
          >
            <p className="text-[15px] font-semibold text-slate-900">{summary.title}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">{summary.body}</p>
          </section>

          {complaint.adminRemarks ? (
            <section
              aria-labelledby="remarks-title"
              className="bg-surface shadow-card rounded-2xl p-5 ring-1 ring-slate-200/80"
            >
              <h2
                id="remarks-title"
                className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900"
              >
                <MessageSquareText className="size-4 text-indigo-600" aria-hidden />
                Latest update from the municipal team
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed whitespace-pre-line text-slate-700">
                {complaint.adminRemarks}
              </p>
              {complaint.remarksUpdatedAt ? (
                <p className="mt-3 text-[12px] text-slate-500">
                  Updated{' '}
                  <time dateTime={complaint.remarksUpdatedAt}>
                    {formatDateTime(complaint.remarksUpdatedAt)}
                  </time>
                </p>
              ) : null}
            </section>
          ) : null}

          <Card title="Timeline">
            <StatusTimeline complaint={complaint} />
          </Card>
        </div>
      </div>
    </article>
  );
}

function PhotoCard({ complaint, imageUrl }: { complaint: CitizenComplaint; imageUrl: string }) {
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
        <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/60 px-2.5 py-1.5 text-[12px] font-medium text-white opacity-90 backdrop-blur-sm transition-opacity group-hover:opacity-100">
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
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Skeleton className="h-72 rounded-2xl" />
        <div className="space-y-6">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
