import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  AuthContext,
  canAccessPath,
  isSafeReturnPath,
  type AuthContextValue,
} from '@/context/auth-context';
import type { User } from '@/types/auth';
import { GuestOnly, RequireAuth } from './guards';

const citizen: User = {
  id: 'u1',
  name: 'Asha',
  email: 'asha@example.test',
  role: 'citizen',
  isDemo: false,
  createdAt: '',
  updatedAt: '',
};

function auth(overrides: Partial<AuthContextValue>): AuthContextValue {
  return {
    status: 'anonymous',
    user: null,
    endedBy: null,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    retrySession: vi.fn(),
    ...overrides,
  };
}

function Where() {
  const location = useLocation();
  return (
    <p data-testid="where">
      {location.pathname}|{JSON.stringify(location.state ?? null)}
    </p>
  );
}

function renderAt(path: string, value: AuthContextValue, state?: unknown) {
  return render(
    <AuthContext value={value}>
      <MemoryRouter
        initialEntries={[
          {
            pathname: path.split('?')[0]!,
            search: path.includes('?') ? `?${path.split('?')[1]}` : '',
            state,
          },
        ]}
      >
        <Routes>
          <Route
            path="/dashboard/*"
            element={
              <RequireAuth role="citizen">
                <p>citizen area</p>
                <Where />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/*"
            element={
              <RequireAuth role="admin">
                <p>admin area</p>
              </RequireAuth>
            }
          />
          <Route
            path="/login"
            element={
              <GuestOnly>
                <Where />
              </GuestOnly>
            }
          />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </AuthContext>,
  );
}

describe('RequireAuth', () => {
  it('sends anonymous users to /login and remembers where they were going', () => {
    renderAt(
      '/dashboard/complaints?status=pending',
      auth({ status: 'anonymous', endedBy: 'expired' }),
    );
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/login|{"from":"/dashboard/complaints?status=pending"}',
    );
  });

  it('does not carry the page into the next sign-in after a deliberate logout', () => {
    renderAt('/dashboard', auth({ status: 'anonymous', endedBy: 'logout' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/login|null');
  });

  it('sends a citizen who opens /admin to their own home', () => {
    renderAt('/admin', auth({ status: 'authenticated', user: citizen }));
    expect(screen.getByTestId('where')).toHaveTextContent('/dashboard');
  });

  it('shows a spinner (not the login page) while the session is restored', () => {
    renderAt('/dashboard', auth({ status: 'loading' }));
    expect(screen.getByRole('status')).toHaveTextContent('Restoring your session');
  });

  it('keeps the session and offers a retry when the server could not be reached', async () => {
    const value = auth({ status: 'unreachable' });
    renderAt('/dashboard', value);
    expect(screen.getByRole('alert')).toHaveTextContent("We can't reach CivicTrack");
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(value.retrySession).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(value.logout).toHaveBeenCalledOnce();
  });

  it('renders the page for the right role', () => {
    renderAt('/dashboard', auth({ status: 'authenticated', user: citizen }));
    expect(screen.getByText('citizen area')).toBeInTheDocument();
  });
});

describe('GuestOnly', () => {
  it('returns a signed-in user to the page they asked for', () => {
    renderAt('/login', auth({ status: 'authenticated', user: citizen }), {
      from: '/dashboard/complaints',
    });
    expect(screen.getByTestId('where')).toHaveTextContent('/dashboard/complaints|');
  });

  it.each(['//evil.example/x', '/\\evil.example', 'https://evil.example', '/admin'])(
    'ignores an unsafe or forbidden return path %j',
    (from) => {
      renderAt('/login', auth({ status: 'authenticated', user: citizen }), { from });
      expect(screen.getByTestId('where')).toHaveTextContent(/^\/dashboard\|/);
    },
  );
});

describe('path helpers', () => {
  it('isSafeReturnPath accepts only same-app absolute paths', () => {
    expect(isSafeReturnPath('/dashboard?x=1')).toBe(true);
    expect(isSafeReturnPath('/')).toBe(true);
    for (const bad of ['//evil', '/\\evil', 'evil', '', 42, null]) {
      expect(isSafeReturnPath(bad)).toBe(false);
    }
  });

  it('canAccessPath matches roles to their areas', () => {
    expect(canAccessPath('admin', '/admin/analytics')).toBe(true);
    expect(canAccessPath('citizen', '/admin')).toBe(false);
    expect(canAccessPath('citizen', '/administrator')).toBe(true);
    expect(canAccessPath('admin', '/dashboard')).toBe(false);
  });
});
