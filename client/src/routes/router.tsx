import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router';
import { ServerWakeNotice } from '@/components/app/ServerWakeNotice';
import { FullPageSpinner } from '@/components/ui/Spinner';
import LandingPage from '@/pages/LandingPage';
import { GuestOnly, RequireAuth } from './guards';

/**
 * Route table.
 *
 * The landing page is bundled eagerly (it's the entry point). Everything
 * else is code-split with React.lazy, so visitors who only see the landing
 * page don't download the auth forms or the app.
 *
 * /dashboard is a layout route: RequireAuth(citizen) + AppShell wrap every
 * citizen page, which render into the shell's <Outlet />.
 * /admin is the same pattern with RequireAuth(admin) and the admin shell.
 */
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));
const AppShell = lazy(() =>
  import('@/components/app/AppShell').then((m) => ({ default: m.AppShell })),
);
const DashboardHome = lazy(() => import('@/pages/citizen/DashboardHome'));
const ReportIssuePage = lazy(() => import('@/pages/citizen/ReportIssuePage'));
const MyComplaintsPage = lazy(() => import('@/pages/citizen/MyComplaintsPage'));
const ComplaintDetailPage = lazy(() => import('@/pages/citizen/ComplaintDetailPage'));
const AdminOverview = lazy(() => import('@/pages/admin/AdminOverview'));
const AdminComplaintsPage = lazy(() => import('@/pages/admin/AdminComplaintsPage'));
const AdminComplaintDetailPage = lazy(() => import('@/pages/admin/AdminComplaintDetailPage'));
const AdminAnalyticsPage = lazy(() => import('@/pages/admin/AdminAnalyticsPage'));

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<FullPageSpinner />}>{children}</Suspense>;
}

/** Inside the app shell: keep the sidebar on screen while a page chunk loads. */
function PageSuspense({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-[50vh] place-items-center text-slate-400" role="status">
          <span className="sr-only">Loading page</span>
          <span className="size-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600 motion-reduce:animate-none" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

/** Root layout: restores scroll position on back/forward, top on new pages. */
function RootLayout() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
      <ServerWakeNotice />
    </>
  );
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      {
        path: '/login',
        element: (
          <GuestOnly>
            <Lazy>
              <LoginPage />
            </Lazy>
          </GuestOnly>
        ),
      },
      {
        path: '/register',
        element: (
          <GuestOnly>
            <Lazy>
              <RegisterPage />
            </Lazy>
          </GuestOnly>
        ),
      },
      {
        path: '/dashboard',
        element: (
          <RequireAuth role="citizen">
            <Lazy>
              <AppShell workspace="citizen" />
            </Lazy>
          </RequireAuth>
        ),
        children: [
          {
            index: true,
            element: (
              <PageSuspense>
                <DashboardHome />
              </PageSuspense>
            ),
          },
          {
            path: 'report',
            element: (
              <PageSuspense>
                <ReportIssuePage />
              </PageSuspense>
            ),
          },
          {
            path: 'complaints',
            element: (
              <PageSuspense>
                <MyComplaintsPage />
              </PageSuspense>
            ),
          },
          {
            path: 'complaints/:complaintId',
            element: (
              <PageSuspense>
                <ComplaintDetailPage />
              </PageSuspense>
            ),
          },
          {
            path: '*',
            element: (
              <Lazy>
                <NotFoundPage />
              </Lazy>
            ),
          },
        ],
      },
      {
        path: '/admin',
        element: (
          <RequireAuth role="admin">
            <Lazy>
              <AppShell workspace="admin" />
            </Lazy>
          </RequireAuth>
        ),
        children: [
          {
            index: true,
            element: (
              <PageSuspense>
                <AdminOverview />
              </PageSuspense>
            ),
          },
          {
            path: 'complaints',
            element: (
              <PageSuspense>
                <AdminComplaintsPage />
              </PageSuspense>
            ),
          },
          {
            path: 'complaints/:complaintId',
            element: (
              <PageSuspense>
                <AdminComplaintDetailPage />
              </PageSuspense>
            ),
          },
          {
            path: 'analytics',
            element: (
              <PageSuspense>
                <AdminAnalyticsPage />
              </PageSuspense>
            ),
          },
          {
            path: '*',
            element: (
              <Lazy>
                <NotFoundPage />
              </Lazy>
            ),
          },
        ],
      },
      {
        path: '*',
        element: (
          <Lazy>
            <NotFoundPage />
          </Lazy>
        ),
      },
    ],
  },
]);
