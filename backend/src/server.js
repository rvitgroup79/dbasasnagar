import { createApp } from './app.js';
import { config } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { startPermissionSync } from './services/permissions.js';

await startPermissionSync(); // roles & permissions from the database (falls back to the defaults)

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`DBA SAS Nagar API on http://localhost:${config.port}  (${config.isProd ? 'production' : 'development'})`);
});

async function shutdown(signal) {
  console.log(`${signal} received — shutting down`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
