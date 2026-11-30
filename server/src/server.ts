import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

/**
 * Process entry point.
 *
 * Order matters: connect to MongoDB first, then listen. If the database is
 * unreachable, the process exits with code 1. The host then reports a failed
 * deploy instead of a "healthy" API that fails every request.
 */
async function main() {
  await connectDatabase();
  console.log(
    env.isCloudinaryConfigured
      ? '[images] Cloudinary configured: image uploads enabled'
      : '[images] Cloudinary not configured: image uploads disabled (complaints without photos still work)',
  );

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`CivicTrack API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Hosts send SIGTERM before stopping a container. Stop accepting new
  // connections, let in-flight requests finish, then close the DB pool.
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down...`);

    server.close(async () => {
      try {
        await disconnectDatabase();
        process.exit(0);
      } catch (err) {
        console.error('Error during shutdown:', err);
        process.exit(1);
      }
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
