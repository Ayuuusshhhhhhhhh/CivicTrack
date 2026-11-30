/**
 * Where the JWT lives on the client.
 *
 * localStorage keeps the session across reloads and tabs. The trade-off is
 * that any script running on the page can read it, so the app must stay
 * free of XSS: React escapes output by default, and we never use
 * dangerouslySetInnerHTML with user content. The server also limits damage
 * with short-lived tokens. See docs/ARCHITECTURE.md.
 *
 * All access goes through these functions, so switching storage later
 * (e.g. to in-memory) is a one-file change.
 */
const STORAGE_KEY = 'civictrack.token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage disabled (some private-browsing modes)
  }
}

export function setToken(token: string) {
  try {
    localStorage.setItem(STORAGE_KEY, token);
  } catch {
    // Ignore: the session just won't survive a reload.
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore.
  }
}

/**
 * Fired when the API rejects the stored token (expired, invalid, deleted
 * user). The AuthProvider (Phase 4) listens for it, clears its user state
 * and sends the user to the login page with a "session expired" message.
 */
export const UNAUTHORIZED_EVENT = 'civictrack:unauthorized';
