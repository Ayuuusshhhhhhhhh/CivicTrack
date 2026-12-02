import { useEffect } from 'react';
import { useBlocker, type Blocker } from 'react-router';

/**
 * Warn before leaving a form with unsaved input.
 *
 * - In-app navigation (links, back/forward inside the SPA): React Router's
 *   useBlocker pauses the navigation; the page shows a confirm dialog and
 *   calls blocker.proceed() or blocker.reset().
 * - Reload, closing the tab, typing a new URL: the browser only allows its
 *   own generic prompt, triggered by preventDefault() on "beforeunload".
 *   Browsers ignore custom text there.
 *
 * Pass `when=false` once the form is pristine or has been submitted.
 */
export function useUnsavedChangesWarning(when: boolean): Blocker {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!when) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Legacy browsers need returnValue set to show the prompt.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [when]);

  // If the form becomes clean while a navigation is paused (e.g. it was just
  // submitted), let that navigation continue.
  useEffect(() => {
    if (!when && blocker.state === 'blocked') blocker.proceed();
  }, [when, blocker]);

  return blocker;
}
