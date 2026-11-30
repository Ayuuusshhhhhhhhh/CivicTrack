import { Schema, model } from 'mongoose';

/**
 * Named sequence counters, one document per sequence:
 *   { _id: 'complaint-2026', seq: 41 }
 *
 * Incremented with an atomic $inc (see services/complaintId.service.ts),
 * which is what makes ID generation safe under concurrent requests.
 */
interface ICounter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<ICounter>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false },
);

export const Counter = model<ICounter>('Counter', counterSchema);
