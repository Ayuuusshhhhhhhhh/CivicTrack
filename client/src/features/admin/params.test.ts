import { describe, expect, it } from 'vitest';
import { parseListView, toSearchParams } from '@/features/complaints/listParams';
import { parseAdminListView, toAdminSearchParams } from './adminListParams';
import { addDaysYmd, formatHours, isYmd, localDayEndIso, localDayStartIso } from './dates';
import { monotonePath } from './components/monotonePath';

describe('list URL state', () => {
  it('round-trips a view and drops defaults', () => {
    const view = parseListView(new URLSearchParams('q=pothole&status=pending&sort=oldest&page=2'));
    expect(view).toEqual({
      q: 'pothole',
      status: 'pending',
      category: undefined,
      sort: 'oldest',
      page: 2,
    });
    expect(toSearchParams(view).toString()).toBe('q=pothole&status=pending&sort=oldest&page=2');
    expect(toSearchParams(parseListView(new URLSearchParams())).toString()).toBe('');
  });

  it('falls back to defaults for hand-edited junk instead of sending it to the API', () => {
    const view = parseListView(new URLSearchParams('status=bogus&category=x&sort=evil&page=-4'));
    expect(view).toEqual({
      q: '',
      status: undefined,
      category: undefined,
      sort: 'newest',
      page: 1,
    });
  });

  it('admin view validates department and dates, and drops an inverted range', () => {
    const view = parseAdminListView(
      new URLSearchParams('department=unassigned&from=2026-03-10&to=2026-03-01'),
    );
    expect(view.department).toBe('unassigned');
    expect(view.from).toBe('2026-03-10');
    expect(view.to).toBeUndefined();
    expect(parseAdminListView(new URLSearchParams('department=nope&from=5')).department).toBe(
      undefined,
    );
    expect(parseAdminListView(new URLSearchParams('from=5')).from).toBeUndefined();
    expect(toAdminSearchParams({ ...view, to: '2026-03-31' }).get('to')).toBe('2026-03-31');
  });
});

describe('date helpers', () => {
  it('validates YYYY-MM-DD and does calendar arithmetic', () => {
    expect(isYmd('2026-02-28')).toBe(true);
    expect(isYmd('2026-2-28')).toBe(false);
    expect(isYmd(null)).toBe(false);
    expect(addDaysYmd('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDaysYmd('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('sends a local calendar day as local midnight to local end-of-day', () => {
    const start = new Date(localDayStartIso('2026-03-01'));
    const end = new Date(localDayEndIso('2026-03-01'));
    expect([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours()]).toEqual([
      2026, 2, 1, 0,
    ]);
    expect(end.getDate()).toBe(1);
    expect(end.getTime() - start.getTime()).toBeGreaterThanOrEqual(23 * 3600_000);
  });

  it('formats hours and shows N/A when there is no data', () => {
    expect(formatHours(null)).toBe('N/A');
  });
});

describe('sparkline curve', () => {
  it('passes through every point and never overshoots (no dip below a zero day)', () => {
    const pts = [0, 0, 5, 0, 0, 3, 3].map((y, i) => ({ x: i * 100, y: 100 - y * 10 }));
    const d = monotonePath(pts);
    const numbers = [...d.matchAll(/-?\d+(\.\d+)?/g)].map((m) => Number(m[0]));
    const ys = numbers.filter((_, i) => i % 2 === 1);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100); // baseline (count 0)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(50); // peak (count 5)
    for (const p of pts) expect(d).toContain(`${p.x},${p.y}`);
  });

  it('handles 0 and 1 points', () => {
    expect(monotonePath([])).toBe('');
    expect(monotonePath([{ x: 5, y: 6 }])).toBe('M5,6');
  });
});
