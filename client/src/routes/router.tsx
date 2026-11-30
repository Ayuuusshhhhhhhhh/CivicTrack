import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router';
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
 * Phases 5 and 6 replace WorkspacePage with the real dashboards; the paths
 * and guards stay as they are.
 */
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const WorkspacePage = lazy(() => import('@/pages/WorkspacePage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<FullPageSpinner />}>{children}</Suspense>;
}

/** Root layout: restores scroll position on back/forward, top on new pages. */
function RootLayout() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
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
              <Outlet />
            </Lazy>
          </RequireAuth>
        ),
        children: [
          { index: true, element: <WorkspacePage role="citizen" /> },
          { path: 'complaints/:complaintId', element: <WorkspacePage role="citizen" /> },
        ],
      },
      {
        path: '/admin',
        element: (
          <RequireAuth role="admin">
            <Lazy>
              <WorkspacePage role="admin" />
            </Lazy>
          </RequireAuth>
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
]);
