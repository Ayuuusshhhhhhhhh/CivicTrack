import { describe, expect, it } from 'vitest';
import { STATUS_TRANSITIONS, canTransition } from '../../src/constants/complaints.js';
import { randomImageSuffix } from '../../src/services/imageStorage.service.js';
import { submissionFingerprint } from '../../src/services/complaint.service.js';
import {
  idempotencyKeySchema,
  listAllComplaintsQuerySchema,
} from '../../src/validators/complaint.validators.js';
import { analyticsQuerySchema } from '../../src/validators/admin.validators.js';
import {
  addDays,
  daysBetween,
  mondayOnOrBefore,
  todayIn,
  zonedMidnightToUtc,
} from '../../src/utils/timezone.js';

describe('admin list date filters (strict)', () => {
  const parse = (q: Record<string, string>) => listAllComplaintsQuerySchema.safeParse(q);

  it('accepts calendar dates as UTC midnight and ISO timestamps with an offset', () => {
    const r = parse({ from: '2026-03-01', to: '2026-03-31T18:29:59.999Z' });
    expect(r.success).toBe(true);
    expect(r.data?.from?.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(r.data?.to?.toISOString()).toBe('2026-03-31T18:29:59.999Z');
    expect(parse({ from: '2026-03-01T00:00:00+05:30' }).data?.from?.toISOString()).toBe(
      '2026-02-28T18:30:00.000Z',
    );
  });

  it.each(['5', 'March 1', '2026-02-31', '2026-13-01', '2026-03-01T10:00', '1e12', 'null'])(
    'rejects %j',
    (value) => {
      expect(parse({ from: value }).success).toBe(false);
    },
  );

  it('treats an empty value as "not set" and still rejects from > to', () => {
    expect(parse({ from: '' }).data?.from).toBeUndefined();
    expect(parse({ from: '2026-03-02', to: '2026-03-01' }).success).toBe(false);
  });
});

describe('analytics query', () => {
  it('rejects invalid zones, impossible dates and ranges over 366 days', () => {
    expect(analyticsQuerySchema.safeParse({ tz: 'Mars/Olympus' }).success).toBe(false);
    expect(analyticsQuerySchema.safeParse({ from: '2026-02-30' }).success).toBe(false);
    expect(analyticsQuerySchema.safeParse({ from: '2025-01-01', to: '2026-01-02' }).success).toBe(
      false,
    );
    expect(analyticsQuerySchema.parse({}).tz).toBe('UTC');
  });
});

describe('Idempotency-Key header', () => {
  it('accepts UUIDs and other 16-128 char URL-safe keys, or no key', () => {
    expect(idempotencyKeySchema.safeParse(crypto.randomUUID()).success).toBe(true);
    expect(idempotencyKeySchema.safeParse('a'.repeat(128)).success).toBe(true);
    expect(idempotencyKeySchema.safeParse(undefined).success).toBe(true);
  });

  it.each(['short', 'a'.repeat(129), '{"$ne":null}', 'has spaces in it ok?', ''])(
    'rejects %j',
    (key) => {
      expect(idempotencyKeySchema.safeParse(key).success).toBe(false);
    },
  );
});

describe('submission fingerprint', () => {
  const base = {
    title: 'Pothole on Lake Road',
    description: 'A deep pothole has formed near the bus stop.',
    category: 'pothole' as const,
    address: '12 Lake Road',
    locationDetails: undefined,
  };

  it('is stable for identical content and changes with any field or the photo', () => {
    const photo = { buffer: Buffer.from('photo-bytes') };
    expect(submissionFingerprint(base)).toBe(submissionFingerprint({ ...base }));
    expect(submissionFingerprint(base)).not.toBe(submissionFingerprint({ ...base, title: 'x' }));
    expect(submissionFingerprint(base)).not.toBe(submissionFingerprint(base, photo));
    expect(submissionFingerprint(base, photo)).not.toBe(
      submissionFingerprint(base, { buffer: Buffer.from('other-bytes') }),
    );
    expect(submissionFingerprint(base)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('photo public ID suffix', () => {
  it('is 16 URL-safe characters (96 random bits) and differs every time', () => {
    const suffixes = new Set(Array.from({ length: 200 }, randomImageSuffix));
    expect(suffixes.size).toBe(200);
    for (const s of suffixes) expect(s).toMatch(/^[A-Za-z0-9_-]{16}$/);
  });
});

describe('status lifecycle', () => {
  it('allows only the documented transitions', () => {
    expect(canTransition('pending', 'in_progress')).toBe(true);
    expect(canTransition('pending', 'rejected')).toBe(true);
    expect(canTransition('in_progress', 'resolved')).toBe(true);
    expect(canTransition('pending', 'resolved')).toBe(false);
    expect(canTransition('resolved', 'in_progress')).toBe(false);
    expect(STATUS_TRANSITIONS.rejected).toEqual([]);
    expect(STATUS_TRANSITIONS.resolved).toEqual([]);
  });
});

describe('time-zone helpers', () => {
  it('finds local midnight across DST changes', () => {
    expect(zonedMidnightToUtc('2026-03-08', 'America/New_York').toISOString()).toBe(
      '2026-03-08T05:00:00.000Z',
    );
    expect(zonedMidnightToUtc('2026-03-09', 'America/New_York').toISOString()).toBe(
      '2026-03-09T04:00:00.000Z',
    );
    expect(zonedMidnightToUtc('2026-01-15', 'Asia/Kolkata').toISOString()).toBe(
      '2026-01-14T18:30:00.000Z',
    );
  });

  it('does calendar arithmetic without local-time drift', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-01-01', '2026-12-31')).toBe(364);
    expect(mondayOnOrBefore('2026-03-08')).toBe('2026-03-02');
    expect(todayIn('Asia/Kolkata', new Date('2026-03-01T20:00:00Z'))).toBe('2026-03-02');
  });
});
