import { Counter } from '../models/Counter.js';

/**
 * Generate the next human-readable complaint ID: CIV-2026-000001.
 *
 * How it stays unique under concurrency:
 *   findOneAndUpdate({ _id: 'complaint-2026' }, { $inc: { seq: 1 } }, { upsert, new })
 * MongoDB applies $inc to one document atomically. If 50 requests arrive at
 * once, the server serialises the 50 increments and each caller gets a
 * different number back. Compare "count documents, add 1", where two
 * requests can read the same count before either saves.
 *
 * The sequence restarts each year because the counter key includes the year.
 * Numbers can have gaps (a request that fails after getting its number
 * leaves that number unused). That's acceptable for ticket numbers.
 * Complaint.complaintId also has a unique index as a final safety net.
 */
export async function nextComplaintId(now = new Date()): Promise<string> {
  const year = now.getUTCFullYear();
  const key = `complaint-${year}`;

  // The very first increment of a year creates the counter (upsert). If two
  // requests both try to create it at the same moment, one can get a
  // duplicate-key error; retrying then finds the existing document.
  for (let attempt = 1; ; attempt++) {
    try {
      const counter = await Counter.findOneAndUpdate(
        { _id: key },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after' },
      ).lean();
      if (!counter) throw new Error('Counter upsert returned no document');
      return `CIV-${year}-${String(counter.seq).padStart(6, '0')}`;
    } catch (err) {
      const duplicate =
        typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
      if (!duplicate || attempt >= 3) throw err;
    }
  }
}
