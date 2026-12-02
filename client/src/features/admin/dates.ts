/**
 * Local-calendar helpers for the admin pages. "Local" means the browser's
 * time zone, which is also what the analytics endpoint is told (tz=...).
 */

/** The browser's IANA time zone, e.g. "Asia/Kolkata". */
export function browserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. */
export function toYmd(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseYmd(ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

export function addDaysYmd(ymd: string, days: number) {
  const date = parseYmd(ymd);
  date.setDate(date.getDate() + days);
  return toYmd(date);
}

export const todayYmd = () => toYmd(new Date());

/** Instant of local 00:00 on that day. */
export const localDayStartIso = (ymd: string) => parseYmd(ymd).toISOString();

/** Instant of local 23:59:59.999 on that day (inclusive end of range). */
export function localDayEndIso(ymd: string) {
  const date = parseYmd(ymd);
  date.setHours(23, 59, 59, 999);
  return date.toISOString();
}

export function isYmd(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toYmd(parseYmd(value)) === value; // rejects 2026-02-30
}

const shortFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const longFmt = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export const formatYmdShort = (ymd: string) => shortFmt.format(parseYmd(ymd));
export const formatYmdLong = (ymd: string) => longFmt.format(parseYmd(ymd));

/** "36.5 hours" -> "1.5 days"; null -> "N/A". */
export function formatHours(hours: number | null) {
  if (hours === null) return 'N/A';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours * 10) / 10} h`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
}
