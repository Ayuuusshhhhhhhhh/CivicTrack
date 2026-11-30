import { createApp } from './app.js';
import { env } from './config/env.js';

/**
 * Process entry point: start listening and shut down cleanly.
 * Phase 2 adds connecting to MongoDB before listening.
 */
async function main() {
  const app = createApp();

  const server = app.listen(env.PORT, () => {
    console.log(`CivicTrack API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Hosts send SIGTERM before stopping a container; finish in-flight
  // requests instead of dropping them.
  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
