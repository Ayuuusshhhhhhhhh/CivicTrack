import { AxiosError } from 'axios';
import { ArrowRight, Loader2, MapPin } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/app/PageHeader';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FormAlert } from '@/components/ui/FormAlert';
import { CharCount, TextAreaField, TextField } from '@/components/ui/FormField';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { createComplaint } from '@/features/complaints/complaintApi';
import {
  EMPTY_FORM,
  FIELD_ORDER,
  LIMITS,
  isDirty,
  validateComplaint,
  type ComplaintErrors,
  type ComplaintField,
  type ComplaintFormValues,
} from '@/features/complaints/complaintValidation';
import { CategoryPicker } from '@/features/complaints/components/CategoryPicker';
import { ImagePicker } from '@/features/complaints/components/ImagePicker';
import { SubmissionSuccess } from '@/features/complaints/components/SubmissionSuccess';
import { useImageSelection } from '@/features/complaints/useImageSelection';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { useUnsavedChangesWarning } from '@/hooks/useUnsavedChangesWarning';
import { getErrorMessage, getFieldErrors, type ApiFailure } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { CitizenComplaint } from '@/types/complaint';

/**
 * Submission phases. Upload progress and server processing are separate:
 * reaching 100% upload only means the bytes left the browser. The complaint
 * exists once the server answers 201 (phase "done").
 */
type Phase =
  | { kind: 'editing' }
  | { kind: 'uploading'; progress: number }
  | { kind: 'processing' }
  | { kind: 'done'; complaint: CitizenComplaint };

interface FormProblem {
  message: ReactNode;
  /** Offer "remove photo" when the photo is the problem and nothing was created. */
  offerRemovePhoto?: boolean;
}

export default function ReportIssuePage() {
  useDocumentMeta('Report an issue · CivicTrack', 'light');
  const toast = useToast();
  const { user } = useAuth();
  const [values, setValues] = useState<ComplaintFormValues>(EMPTY_FORM);
  const [touched, setTouched] = useState<Partial<Record<ComplaintField, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<ComplaintErrors>({});
  const [imageError, setImageError] = useState<string>();
  const [problem, setProblem] = useState<FormProblem | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'editing' });
  const { image, select, clear } = useImageSelection();

  // Synchronous lock: blocks a second submit even before React re-renders
  // the disabled button (e.g. a fast double-click or Enter held down).
  const submitting = useRef(false);

  // Idempotency key for this report. It is sent with every attempt and
  // kept across failures, so if a response was lost and the citizen submits
  // again, the server returns the complaint it already stored instead of
  // creating a second one. It is replaced only once a complaint is created
  // (or when the server says the key belongs to a different report).
  const submissionKey = useRef<string>(crypto.randomUUID());

  const categoryRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const addressRef = useRef<HTMLInputElement>(null);
  const locationRef = useRef<HTMLInputElement>(null);
  // Only read inside event handlers, never during render.
  const elementFor = (field: ComplaintField) =>
    ({
      category: categoryRef,
      title: titleRef,
      description: descriptionRef,
      address: addressRef,
      locationDetails: locationRef,
    })[field].current;

  const busy = phase.kind === 'uploading' || phase.kind === 'processing';
  const dirty = isDirty(values, image?.file ?? null);
  const blocker = useUnsavedChangesWarning(dirty && phase.kind !== 'done');

  const clientErrors = validateComplaint(values);
  const errorFor = (field: ComplaintField) =>
    (touched[field] ? clientErrors[field] : undefined) ?? serverErrors[field];

  function update<K extends ComplaintField>(field: K, value: ComplaintFormValues[K]) {
    setValues((v) => ({ ...v, [field]: value }));
    setServerErrors((e) => ({ ...e, [field]: undefined }));
    setProblem(null);
  }
  const touch = (field: ComplaintField) => () => setTouched((t) => ({ ...t, [field]: true }));

  async function onSelectImage(file: File) {
    setProblem(null);
    const error = await select(file);
    setImageError(error ?? undefined);
  }

  // Focus requests are applied after React re-renders: when a submission
  // fails, the inputs are still disabled at that moment, and a disabled
  // element can't receive focus.
  const [focusRequest, setFocusRequest] = useState<{ field: ComplaintField } | null>(null);
  useEffect(() => {
    if (focusRequest) elementFor(focusRequest.field)?.focus();
  }, [focusRequest]);

  function focusFirst(errors: ComplaintErrors) {
    const first = FIELD_ORDER.find((f) => errors[f]);
    if (first) setFocusRequest({ field: first });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;

    setTouched({
      category: true,
      title: true,
      description: true,
      address: true,
      locationDetails: true,
    });
    const errors = validateComplaint(values);
    if (Object.keys(errors).length > 0) {
      focusFirst(errors);
      return;
    }

    submitting.current = true;
    setProblem(null);
    setPhase(image ? { kind: 'uploading', progress: 0 } : { kind: 'processing' });

    try {
      const complaint = await createComplaint(
        {
          title: values.title.trim(),
          description: values.description.trim(),
          category: values.category as Exclude<ComplaintFormValues['category'], ''>,
          address: values.address.trim(),
          locationDetails: values.locationDetails.trim() || undefined,
        },
        image?.file ?? null,
        (fraction) =>
          // Once every byte is sent, switch to "processing": the server is
          // now storing the photo and creating the complaint.
          setPhase(
            fraction >= 1 ? { kind: 'processing' } : { kind: 'uploading', progress: fraction },
          ),
        submissionKey.current,
      );
      submissionKey.current = crypto.randomUUID(); // the next report is a new submission
      setPhase({ kind: 'done', complaint });
      clear(); // releases the preview URL; the photo now lives on Cloudinary
      toast.show({
        tone: 'success',
        title: 'Complaint submitted',
        description: `Your tracking ID is ${complaint.complaintId}.`,
      });
      window.scrollTo({ top: 0 });
    } catch (error) {
      // Values and the selected photo stay exactly as they were.
      setPhase({ kind: 'editing' });
      handleError(error);
    } finally {
      submitting.current = false;
    }
  }

  function handleError(error: unknown) {
    if (!(error instanceof AxiosError)) {
      setProblem({ message: getErrorMessage(error) });
      return;
    }
    const code = (error.response?.data as ApiFailure | undefined)?.error?.code;

    if (!error.response) {
      // No response: the request may or may not have reached the server.
      // Retrying with the same submission key is safe (the server returns
      // the stored complaint rather than filing a second one), but we still
      // let the citizen decide instead of retrying automatically.
      setProblem({
        message: (
          <>
            We couldn't confirm your submission because the connection failed. Your report may still
            have been received. Submit again when you're back online: if it already arrived, you'll
            get the same tracking ID, not a duplicate. You can also check{' '}
            <Link to="/dashboard/complaints" className="font-medium underline underline-offset-2">
              My complaints
            </Link>
            .
          </>
        ),
      });
      return;
    }

    switch (code) {
      case 'IDEMPOTENCY_KEY_MISMATCH':
        // An earlier attempt of this form was stored, and the form has
        // changed since. Start a fresh submission so this version can be
        // sent as a new complaint if the citizen wants that.
        submissionKey.current = crypto.randomUUID();
        setProblem({
          message: (
            <>
              An earlier version of this report was already received. Check{' '}
              <Link to="/dashboard/complaints" className="font-medium underline underline-offset-2">
                My complaints
              </Link>
              . To file these details as a separate complaint, submit again.
            </>
          ),
        });
        return;
      case 'VALIDATION_ERROR': {
        const fieldErrors = getFieldErrors(error) as ComplaintErrors;
        setServerErrors(fieldErrors);
        if (fieldErrors.image) setImageError(fieldErrors.image);
        setProblem({ message: 'Some details need fixing. Check the highlighted fields.' });
        focusFirst(fieldErrors);
        return;
      }
      case 'INVALID_FILE_TYPE':
      case 'PAYLOAD_TOO_LARGE':
        setImageError(getErrorMessage(error));
        setProblem({ message: 'The photo was rejected. Choose a different one or remove it.' });
        return;
      case 'IMAGE_UPLOAD_UNAVAILABLE':
      case 'IMAGE_UPLOAD_FAILED':
        setProblem({ message: getErrorMessage(error), offerRemovePhoto: true });
        return;
      default:
        // 429 (rate limited), 5xx, etc. Shown as the server phrased it.
        // A 401 is handled globally: the session ends and the user is sent to log in.
        setProblem({ message: getErrorMessage(error) });
    }
  }

  function startAnother() {
    setValues(EMPTY_FORM);
    setTouched({});
    setServerErrors({});
    setImageError(undefined);
    setProblem(null);
    setPhase({ kind: 'editing' });
  }

  if (phase.kind === 'done') {
    return <SubmissionSuccess complaint={phase.complaint} onReportAnother={startAnother} />;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Report an issue"
        description="Tell us what's wrong and where. You'll get a tracking ID as soon as it's submitted."
      />

      <form noValidate onSubmit={onSubmit} className="mt-8 space-y-5" aria-busy={busy}>
        <Section
          number={1}
          title="What's the issue?"
          description="Pick the closest category and give it a short title."
        >
          <CategoryPicker
            value={values.category}
            onChange={(c) => {
              update('category', c);
              touch('category')();
            }}
            error={errorFor('category')}
            disabled={busy}
            firstInputRef={categoryRef}
          />
          <TextField
            ref={titleRef}
            tone="light"
            label="Title"
            name="title"
            placeholder="e.g. Deep pothole near the bus stop"
            value={values.title}
            onChange={(e) => update('title', e.target.value)}
            onBlur={touch('title')}
            error={errorFor('title')}
            aside={<CharCount value={values.title} max={LIMITS.title.max} />}
            maxLength={LIMITS.title.max + 20}
            disabled={busy}
            required
          />
          <TextAreaField
            ref={descriptionRef}
            label="Description"
            name="description"
            placeholder="What did you see, how big is it, and since when? Anything that helps the team find and fix it."
            value={values.description}
            onChange={(e) => update('description', e.target.value)}
            onBlur={touch('description')}
            error={errorFor('description')}
            hint="At least 20 characters."
            aside={<CharCount value={values.description} max={LIMITS.description.max} />}
            disabled={busy}
            required
          />
        </Section>

        <Section
          number={2}
          title="Where is it?"
          description="The address the municipal team should go to."
        >
          <TextField
            ref={addressRef}
            tone="light"
            label="Address"
            name="address"
            autoComplete="street-address"
            placeholder="Street, area, city"
            icon={<MapPin className="size-4" aria-hidden />}
            value={values.address}
            onChange={(e) => update('address', e.target.value)}
            onBlur={touch('address')}
            error={errorFor('address')}
            maxLength={LIMITS.address.max + 20}
            disabled={busy}
            required
          />
          <TextField
            ref={locationRef}
            tone="light"
            label="Location details"
            optional
            name="locationDetails"
            placeholder="Landmark, lane, or which side of the road"
            value={values.locationDetails}
            onChange={(e) => update('locationDetails', e.target.value)}
            onBlur={touch('locationDetails')}
            error={errorFor('locationDetails')}
            aside={
              values.locationDetails ? (
                <CharCount value={values.locationDetails} max={LIMITS.locationDetails.max} />
              ) : null
            }
            maxLength={LIMITS.locationDetails.max + 20}
            disabled={busy}
          />
        </Section>

        <Section
          number={3}
          title="Add a photo"
          description="Optional, but a photo helps the team see the problem straight away."
          optional
        >
          {user?.isDemo ? (
            // The API refuses uploads from the shared demo account.
            <p className="rounded-xl bg-slate-50 px-4 py-3.5 text-[13.5px] leading-relaxed text-slate-600 ring-1 ring-slate-200 ring-inset">
              Photo uploads are turned off for the shared demo account. Register your own account to
              attach a photo.
            </p>
          ) : (
            <ImagePicker
              image={image}
              onSelect={onSelectImage}
              onRemove={() => {
                clear();
                setImageError(undefined);
                setProblem(null);
              }}
              error={imageError}
              disabled={busy}
              uploadProgress={phase.kind === 'uploading' ? phase.progress : undefined}
            />
          )}
        </Section>

        <div className="bg-canvas/90 sticky bottom-0 z-10 -mx-4 border-t border-slate-200/80 px-4 py-4 backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
          {problem ? (
            <div className="mb-4">
              <FormAlert tone="light">
                {problem.message}
                {problem.offerRemovePhoto && image ? (
                  <button
                    type="button"
                    onClick={() => {
                      clear();
                      setProblem(null);
                    }}
                    className="mt-2 block font-medium underline underline-offset-2"
                  >
                    Remove the photo and try again
                  </button>
                ) : null}
              </FormAlert>
            </div>
          ) : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p
              className={cn('text-[12.5px] text-slate-600', !busy && 'max-sm:hidden')}
              aria-live="polite"
            >
              {phase.kind === 'uploading'
                ? `Uploading photo… ${Math.round(phase.progress * 100)}%`
                : phase.kind === 'processing'
                  ? image
                    ? 'Photo uploaded. Saving your report…'
                    : 'Saving your report…'
                  : 'Your report is linked to your account and visible only to you and municipal staff.'}
            </p>
            <Button
              type="submit"
              variant="light"
              size="lg"
              disabled={busy}
              className="rounded-xl"
              iconRight={
                busy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <ArrowRight className="size-4 text-teal-300" aria-hidden />
                )
              }
            >
              {busy ? 'Submitting…' : 'Submit report'}
            </Button>
          </div>
        </div>
      </form>

      <Dialog
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without submitting?"
        description="Your report hasn't been submitted. If you leave now, what you've entered will be lost."
      >
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            size="md"
            className="rounded-lg"
            onClick={() => blocker.reset?.()}
          >
            Keep editing
          </Button>
          <Button
            variant="light"
            size="md"
            className="rounded-lg bg-rose-600 hover:bg-rose-700"
            onClick={() => blocker.proceed?.()}
          >
            Discard and leave
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

function Section({
  number,
  title,
  description,
  optional,
  children,
}: {
  number: number;
  title: string;
  description: string;
  optional?: boolean;
  children: ReactNode;
}) {
  const headingId = `report-section-${number}`;
  return (
    <section
      aria-labelledby={headingId}
      className="bg-surface shadow-card rounded-2xl p-5 ring-1 ring-slate-200/80 sm:p-6"
    >
      <div className="flex gap-3.5">
        <span
          aria-hidden
          className="bg-brand-950 grid size-7 shrink-0 place-items-center rounded-full font-mono text-[12px] font-semibold text-teal-300"
        >
          {number}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="text-[15px] font-semibold text-slate-900">
            {title}
            {optional ? (
              <span className="ml-2 text-xs font-normal text-slate-500">Optional</span>
            ) : null}
          </h2>
          <p className="mt-0.5 text-[13px] text-slate-500">{description}</p>
          <div className="mt-5 space-y-5">{children}</div>
        </div>
      </div>
    </section>
  );
}
