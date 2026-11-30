import { useEffect } from 'react';

/**
 * Per-page <title> and theme. `theme: 'dark'` sets data-theme on <html>, so
 * overscroll areas, scrollbars and form controls match the dark marketing
 * pages instead of flashing the light app background.
 */
export function useDocumentMeta(title: string, theme: 'dark' | 'light') {
  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
}
