/**
 * Calendar dates in a given IANA time zone, without a date library.
 *
 * Analytics ranges are calendar days in the admin's zone ("1–31 March in
 * Asia/Kolkata"), but MongoDB stores UTC instants. These helpers convert
 * between the two. Calendar arithmetic (adding days, finding Mondays) is
 * done on plain Y-M-D values, which is zone-independent.
 */

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Offset of `tz` from UTC at instant `utcMs`, in ms (e.g. +5:30 -> 19_800_000). */
function offsetAt(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * The UTC instant of 00:00 on `ymd` (YYYY-MM-DD) in `tz`.
 * Two passes, so a DST change near midnight is handled correctly.
 */
export function zonedMidnightToUtc(ymd: string, tz: string): Date {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  let utc = guess - offsetAt(guess, tz);
  utc = guess - offsetAt(utc, tz);
  return new Date(utc);
}

/** Today's calendar date in `tz` as YYYY-MM-DD. */
export function todayIn(tz: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

const toUtcDate = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUtcDate = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(ymd: string, days: number): string {
  const date = toUtcDate(ymd);
  date.setUTCDate(date.getUTCDate() + days);
  return fromUtcDate(date);
}

/** Whole days from `a` to `b` (calendar dates). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtcDate(b).getTime() - toUtcDate(a).getTime()) / 86_400_000);
}

/** The Monday on or before `ymd`. */
export function mondayOnOrBefore(ymd: string): string {
  const weekday = toUtcDate(ymd).getUTCDay(); // 0 = Sunday
  return addDays(ymd, -((weekday + 6) % 7));
}
