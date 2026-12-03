/**
 * Read-only index report: compares the indexes that exist in the database
 * with the ones the Mongoose schemas declare. It changes nothing.
 *
 *   npm run db:indexes -w server          (database from MONGODB_DB_NAME)
 *   npm run db:indexes:prod -w server     (compiled build)
 *
 * "extra" indexes exist in the database but are no longer declared (for
 * example the pre-Phase 7 ones). Remove them only after review, with
 * Model.syncIndexes() or in the Atlas UI. "missing" indexes are created by
 * Mongoose when the API starts.
 */
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Complaint } from '../models/Complaint.js';
import { Counter } from '../models/Counter.js';
import { User } from '../models/User.js';

/** Canonical name MongoDB gives an index with this key, e.g. "createdAt_-1__id_-1". */
const defaultName = (key: Record<string, unknown>) =>
  Object.entries(key)
    .map(([field, dir]) => `${field}_${String(dir)}`)
    .join('_');

async function main() {
  await connectDatabase();
  try {
    console.log(`Database: ${mongoose.connection.name} (read-only report)\n`);
    for (const model of [User, Complaint, Counter]) {
      const declared = new Set([
        '_id_',
        ...model.schema
          .indexes()
          .map(([key, options]) => (options.name as string) ?? defaultName(key)),
      ]);
      let existing: { name?: string; key: Record<string, unknown> }[] = [];
      try {
        existing = await model.collection.indexes();
      } catch {
        // Collection doesn't exist yet.
      }
      const existingNames = new Set(existing.map((i) => i.name ?? defaultName(i.key)));
      console.log(
        `${model.collection.collectionName}: ${await model.estimatedDocumentCount()} documents`,
      );
      for (const index of existing) {
        const name = index.name ?? defaultName(index.key);
        console.log(`  ${declared.has(name) ? 'ok     ' : 'EXTRA  '} ${name}`);
      }
      for (const name of declared) {
        if (!existingNames.has(name))
          console.log(`  MISSING ${name} (created when the API starts)`);
      }
      console.log('');
    }
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err: unknown) => {
  console.error('[indexes] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
