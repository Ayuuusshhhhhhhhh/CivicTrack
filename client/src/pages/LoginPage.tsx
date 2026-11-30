import { AxiosError } from 'axios';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button } from '@/components/ui/Button';
import { FormAlert } from '@/components/ui/FormAlert';
import { PasswordField, TextField } from '@/components/ui/FormField';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { validateEmail, validateLoginPassword } from '@/features/auth/validation';
import { getErrorMessage, getFieldErrors, type ApiFailure } from '@/lib/api';

type Field = 'email' | 'password';
type Errors = Partial<Record<Field, string>>;

function validate(values: Record<Field, string>): Errors {
  const errors: Errors = {};
  const email = validateEmail(values.email);
  const password = validateLoginPassword(values.password);
  if (email) errors.email = email;
  if (password) errors.password = password;
  return errors;
}

/**
 * Login form. On success it only updates auth state; <GuestOnly> around
 * this route performs the redirect (back to the requested page, or the
 * user's home), so there is exactly one place that decides where to go.
 */
export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const redirectedFrom = (location.state as { from?: string } | null)?.from;

  const [values, setValues] = useState<Record<Field, string>>({ email: '', password: '' });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  // Only read inside event handlers, never during render.
  const inputFor = (field: Field) => (field === 'email' ? emailRef : passwordRef).current;

  const clientErrors = validate(values);
  // Client errors show once a field was touched; server errors until edited.
  const errorFor = (field: Field) =>
    (touched[field] ? clientErrors[field] : undefined) ?? serverErrors[field];

  const update = (field: Field) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    setServerErrors((e) => ({ ...e, [field]: undefined }));
    setFormError(null);
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched({ email: true, password: true });
    const errors = validate(values);
    const firstInvalid = (Object.keys(errors) as Field[])[0];
    if (firstInvalid) {
      inputFor(firstInvalid)?.focus();
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const user = await login({ email: values.email.trim(), password: values.password });
      toast.show({ tone: 'success', title: `Welcome back, ${user.name.split(' ')[0]}` });
    } catch (error) {
      setSubmitting(false);
      const code =
        error instanceof AxiosError ? (error.response?.data as ApiFailure)?.error?.code : undefined;
      if (code === 'INVALID_CREDENTIALS') {
        setFormError('Incorrect email or password. Please try again.');
        passwordRef.current?.select();
      } else if (code === 'VALIDATION_ERROR') {
        setServerErrors(getFieldErrors(error) as Errors);
      } else {
        setFormError(getErrorMessage(error));
      }
    }
  }

  return (
    <AuthLayout
      documentTitle="Log in"
      title="Welcome back"
      subtitle="Log in to report issues and follow your complaints."
      footer={
        <>
          New to CivicTrack?{' '}
          <Link
            to="/register"
            state={location.state}
            className="font-medium text-teal-300 hover:text-teal-200"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form
        noValidate
        onSubmit={onSubmit}
        className="space-y-5"
        aria-describedby={formError ? 'login-error' : undefined}
      >
        {redirectedFrom && !formError ? (
          <p className="rounded-xl bg-teal-400/10 px-4 py-3 text-sm text-teal-100 ring-1 ring-teal-300/20 ring-inset">
            Please log in to continue.
          </p>
        ) : null}
        {formError ? (
          <div id="login-error">
            <FormAlert>{formError}</FormAlert>
          </div>
        ) : null}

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
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
          error={errorFor('email')}
          required
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Your password"
          icon={<Lock className="size-4" aria-hidden />}
          value={values.password}
          onChange={(e) => update('password')(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          error={errorFor('password')}
          required
        />

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={submitting}
          loadingText="Logging in…"
          iconRight={<ArrowRight className="size-4" aria-hidden />}
        >
          Log in
        </Button>
      </form>
    </AuthLayout>
  );
}
