import { AxiosError } from 'axios';
import { ArrowRight, Check, Lock, Mail, User } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button } from '@/components/ui/Button';
import { FormAlert } from '@/components/ui/FormAlert';
import { PasswordField, TextField } from '@/components/ui/FormField';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import {
  PASSWORD_RULES,
  validateEmail,
  validateName,
  validateNewPassword,
} from '@/features/auth/validation';
import { getErrorMessage, getFieldErrors, type ApiFailure } from '@/lib/api';
import { cn } from '@/lib/cn';

type Field = 'name' | 'email' | 'password' | 'confirmPassword';
type Values = Record<Field, string>;
type Errors = Partial<Record<Field, string>>;

const FIELD_ORDER: Field[] = ['name', 'email', 'password', 'confirmPassword'];

function validate(values: Values): Errors {
  const errors: Errors = {
    name: validateName(values.name),
    email: validateEmail(values.email),
    password: validateNewPassword(values.password),
    confirmPassword: !values.confirmPassword
      ? 'Please confirm your password'
      : values.confirmPassword !== values.password
        ? 'Passwords do not match'
        : undefined,
  };
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as Errors;
}

/**
 * Citizen registration. The request body is exactly { name, email,
 * password }: there is no role field (the server always creates citizens),
 * and confirmPassword never leaves the browser.
 */
export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const location = useLocation();

  const [values, setValues] = useState<Values>({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  // Only read inside event handlers, never during render.
  const inputFor = (field: Field) =>
    ({ name: nameRef, email: emailRef, password: passwordRef, confirmPassword: confirmRef })[field]
      .current;

  const clientErrors = validate(values);
  const errorFor = (field: Field) =>
    (touched[field] ? clientErrors[field] : undefined) ?? serverErrors[field];

  const update = (field: Field) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setServerErrors((e) => ({ ...e, [field]: undefined }));
    if (field === 'email') setEmailTaken(false);
    setFormError(null);
  };
  const blur = (field: Field) => () => setTouched((t) => ({ ...t, [field]: true }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched({ name: true, email: true, password: true, confirmPassword: true });
    const errors = validate(values);
    const firstInvalid = FIELD_ORDER.find((f) => errors[f]);
    if (firstInvalid) {
      inputFor(firstInvalid)?.focus();
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const user = await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      toast.show({
        tone: 'success',
        title: `Welcome to CivicTrack, ${user.name.split(' ')[0]}`,
        description: 'Your citizen account is ready.',
      });
    } catch (error) {
      setSubmitting(false);
      const code =
        error instanceof AxiosError ? (error.response?.data as ApiFailure)?.error?.code : undefined;
      if (code === 'CONFLICT') {
        setEmailTaken(true);
        setServerErrors({ email: 'An account with this email already exists.' });
        emailRef.current?.focus();
      } else if (code === 'VALIDATION_ERROR') {
        const fieldErrors = getFieldErrors(error) as Errors;
        setServerErrors(fieldErrors);
        const first = FIELD_ORDER.find((f) => fieldErrors[f]);
        if (first) inputFor(first)?.focus();
      } else {
        setFormError(getErrorMessage(error));
      }
    }
  }

  return (
    <AuthLayout
      documentTitle="Create an account"
      title="Create your account"
      subtitle="Report civic issues and track every one to resolution."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            state={location.state}
            className="font-medium text-teal-300 hover:text-teal-200"
          >
            Log in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-5">
        {formError ? <FormAlert>{formError}</FormAlert> : null}

        <TextField
          ref={nameRef}
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Asha Rao"
          icon={<User className="size-4" aria-hidden />}
          value={values.name}
          onChange={(e) => update('name')(e.target.value)}
          onBlur={blur('name')}
          error={errorFor('name')}
          maxLength={80}
          required
        />
        <TextField
          ref={emailRef}
          label="Email address"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          icon={<Mail className="size-4" aria-hidden />}
          value={values.email}
          onChange={(e) => update('email')(e.target.value)}
          onBlur={blur('email')}
          error={errorFor('email')}
          required
        />
        {emailTaken ? (
          <p className="-mt-3 text-xs text-slate-400">
            <Link to="/login" className="font-medium text-teal-300 hover:text-teal-200">
              Log in instead
            </Link>{' '}
            if this is your account.
          </p>
        ) : null}
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="new-password"
          autoComplete="new-password"
          placeholder="Create a password"
          icon={<Lock className="size-4" aria-hidden />}
          value={values.password}
          onChange={(e) => update('password')(e.target.value)}
          onBlur={blur('password')}
          error={errorFor('password')}
          hint={<PasswordChecklist value={values.password} />}
          required
        />
        <PasswordField
          ref={confirmRef}
          label="Confirm password"
          name="confirm-password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          icon={<Lock className="size-4" aria-hidden />}
          value={values.confirmPassword}
          onChange={(e) => update('confirmPassword')(e.target.value)}
          onBlur={blur('confirmPassword')}
          error={errorFor('confirmPassword')}
          required
        />

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={submitting}
          loadingText="Creating your account…"
          iconRight={<ArrowRight className="size-4" aria-hidden />}
        >
          Create account
        </Button>
        <p className="text-center text-xs text-slate-500">
          New accounts are citizen accounts. Municipal staff accounts are created by an
          administrator.
        </p>
      </form>
    </AuthLayout>
  );
}

/** Live password rules; each turns teal as it is met. */
function PasswordChecklist({ value }: { value: string }) {
  return (
    <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(value);
        return (
          <li
            key={rule.id}
            className={cn(
              'flex items-center gap-1.5 transition-colors',
              met ? 'text-teal-300' : 'text-slate-500',
            )}
          >
            <span
              className={cn(
                'grid size-3.5 place-items-center rounded-full ring-1 transition-colors',
                met ? 'bg-teal-400/20 ring-teal-300/50' : 'ring-slate-600',
              )}
            >
              {met ? <Check className="size-2.5" strokeWidth={3} aria-hidden /> : null}
            </span>
            {rule.label}
            <span className="sr-only">{met ? '(met)' : '(not met)'}</span>
          </li>
        );
      })}
    </ul>
  );
}
