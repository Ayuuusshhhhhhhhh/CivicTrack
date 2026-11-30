import { HOME_BY_ROLE, useAuth } from '@/context/auth-context';

/**
 * Where "Report an Issue" / "Get Started" should go for the current visitor:
 *  - guests:            /register (create an account first)
 *  - signed-in users:   their own home (/dashboard or /admin)
 */
export function useReportDestination() {
  const { status, user } = useAuth();
  if (status === 'authenticated' && user) {
    return { to: HOME_BY_ROLE[user.role], signedIn: true };
  }
  return { to: '/register', signedIn: false };
}
