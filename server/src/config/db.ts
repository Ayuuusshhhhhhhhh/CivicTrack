import mongoose from 'mongoose';
import { env } from './env.js';

/**
 * MongoDB connection lifecycle.
 *
 * - connectDatabase() is awaited before the HTTP server starts listening, so
 *   the API never accepts requests it cannot serve.
 * - Connection events are logged so drops and reconnects show up in hosting
 *   logs. The URI is never logged, only the host and database name.
 */

// Reject query filters on fields not in the schema instead of silently
// ignoring them, which closes a class of NoSQL-injection-style bugs.
mongoose.set('strictQuery', true);

let listenersAttached = false;
let closingIntentionally = false;
let hasConnected = false;

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  const { connection } = mongoose;
  connection.on('disconnected', () => {
    // Only warn about unexpected drops of a working connection, not a failed
    // first attempt (reported by connectDatabase) or our own shutdown.
    if (hasConnected && !closingIntentionally)
      console.warn('[db] MongoDB disconnected, driver will retry');
  });
  connection.on('reconnected', () => console.log('[db] MongoDB reconnected'));
  connection.on('error', (err: Error) => console.error('[db] MongoDB error:', err.message));
}

export async function connectDatabase() {
  attachConnectionListeners();

  try {
    await mongoose.connect(env.MONGODB_URI, {
      dbName: env.MONGODB_DB_NAME,
      // Fail startup within 10 s instead of hanging if Atlas is unreachable
      // (wrong credentials, IP not on the Atlas access list, DNS issues).
      serverSelectionTimeoutMS: 10_000,
      maxPoolSize: 10,
    });
  } catch (err) {
    // Mongo driver messages don't include the password; show the reason
    // and a hint, not the URI.
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Could not connect to MongoDB: ${reason}\n` +
        '  Check MONGODB_URI, your database user credentials, and that this ' +
        "machine's IP is on the Atlas Network Access list.",
      { cause: err },
    );
  }

  hasConnected = true;
  const { host, name } = mongoose.connection;
  console.log(`[db] Connected to MongoDB (host: ${host}, database: ${name})`);
}

export async function disconnectDatabase() {
  closingIntentionally = true;
  await mongoose.connection.close();
  console.log('[db] MongoDB connection closed');
}

/** True when the connection is ready to serve queries. Used by /api/health. */
export function isDatabaseConnected() {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
