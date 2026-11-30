import { CalendarDays, LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { useParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/ui/Logo';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import type { Role } from '@/types/auth';

/**
 * Temporary signed-in page for /dashboard, /dashboard/complaints/:id and
 * /admin until Phases 5 and 6 build the real dashboards. Everything shown
 * is real: the account comes from GET /auth/me (via AuthProvider) and
 * "Log out" really ends the session. Uses the light product theme.
 */
const copy: Record<Role, { title: string; next: string }> = {
  citizen: {
    title: 'Citizen workspace',
    next: 'Your dashboard for reporting issues and tracking complaints is coming in the next release.',
  },
  admin: {
    title: 'Admin workspace',
    next: 'The complaint management dashboard for administrators is coming in an upcoming release.',
  },
};

export default function WorkspacePage({ role }: { role: Role }) {
  const { user, logout } = useAuth();
  const toast = useToast();
  const { complaintId } = useParams();
  useDocumentMeta(`${copy[role].title} · CivicTrack`, 'light');

  if (!user) return null; // RequireAuth guarantees a user; this keeps TypeScript honest.

  const details = [
    { icon: UserRound, label: 'Name', value: user.name },
    { icon: Mail, label: 'Email', value: user.email },
    {
      icon: ShieldCheck,
      label: 'Role',
      value: user.role === 'admin' ? 'Administrator' : 'Citizen',
    },
    {
      icon: CalendarDays,
      label: 'Member since',
      value: new Date(user.createdAt).toLocaleDateString(undefined, { dateStyle: 'long' }),
    },
  ];

  const onLogout = () => {
    logout();
    toast.show({ tone: 'info', title: 'You have been logged out' });
  };

  return (
    <div className="bg-canvas min-h-dvh">
      <header className="bg-surface border-b border-slate-200">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
          <Logo tone="light" />
          <Button
            variant="outline"
            size="sm"
            onClick={onLogout}
            iconRight={<LogOut className="size-4" aria-hidden />}
          >
            Log out
          </Button>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
        <p className="text-sm font-medium text-indigo-600">{copy[role].title}</p>
        <h1 className="text-brand-950 mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          Welcome, {user.name.split(' ')[0]}
        </h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-slate-600">
          {copy[role].next}
        </p>

        {complaintId ? (
          <p className="mt-6 rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-800 ring-1 ring-indigo-200">
            Complaint details for <span className="font-mono font-medium">{complaintId}</span> will
            appear here once the citizen dashboard is released.
          </p>
        ) : null}

        <section
          aria-labelledby="account-title"
          className="bg-surface shadow-card mt-10 max-w-2xl rounded-2xl border border-slate-200"
        >
          <h2
            id="account-title"
            className="border-b border-slate-100 px-6 py-4 text-sm font-semibold text-slate-900"
          >
            Your account
          </h2>
          <dl className="divide-y divide-slate-100">
            {details.map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center gap-4 px-6 py-4">
                <Icon className="size-4 shrink-0 text-slate-400" aria-hidden />
                <dt className="w-32 shrink-0 text-sm text-slate-500">{label}</dt>
                <dd className="min-w-0 truncate text-sm font-medium text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  );
}
