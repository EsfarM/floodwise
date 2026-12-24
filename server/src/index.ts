import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { runMigrations } from './db/migrate.js';
import { createDatabaseClient } from './db/pool.js';
import { seedDemoAccount } from './db/seed.js';

async function start(): Promise<void> {
  const config = loadConfig();
  const db = await createDatabaseClient(config);

  console.log(`[FloodWise] Running PostgreSQL migrations (driver=${db.driver})...`);
  await runMigrations(db);

  console.log('[FloodWise] Ensuring idempotent demo homeowner seed...');
  await seedDemoAccount(db);

  const app = createApp({ db, config });

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[FloodWise] Server listening on http://0.0.0.0:${config.port}`);
  });

  const shutdown = async () => {
    console.log('[FloodWise] Shutting down gracefully...');
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((err) => {
  console.error('[FloodWise] Fatal startup error:', err);
  process.exit(1);
});
