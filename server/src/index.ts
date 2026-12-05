import { app } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { recoverStalePendingMaterials } from './services/recoveryService';
import { jobQueue } from './services/jobQueue';

const server = app.listen(env.PORT, async () => {
  console.log(
    `🚀  Server listening on http://localhost:${env.PORT}  [${env.NODE_ENV}]`
  );
  // Startup recovery: reset stale locks/orphaned jobs, then start durable job worker
  await recoverStalePendingMaterials();
  jobQueue.start();
});

let shuttingDown = false;

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[Shutdown] Received ${signal}. Stopping job worker and closing server...`);
  jobQueue.stop();

  const forceExitTimer = setTimeout(() => {
    console.error('[Shutdown] Timed out waiting for clean exit; forcing exit.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close(async (err) => {
    if (err) {
      console.error('[Shutdown] Error closing HTTP server:', err);
    }
    try {
      await prisma.$disconnect();
    } finally {
      clearTimeout(forceExitTimer);
      process.exit(err ? 1 : 0);
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
