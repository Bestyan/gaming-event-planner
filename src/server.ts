import { createApp } from './app.ts';
import { loadConfig } from './config.ts';
import { ListsRepository } from './database/lists.ts';
import { migrate } from './database/migrate.ts';
import { createPool } from './database/pool.ts';
import { RoundsRepository } from './database/rounds.ts';

const config = loadConfig();
const pool = createPool(config.databaseConnectionString, config.databaseCaCertificate);

const applied = await migrate(pool);
if (applied.length) console.log(`Applied migrations: ${applied.join(', ')}`);

const app = createApp(config, { rounds: new RoundsRepository(pool), lists: new ListsRepository(pool) });
const server = app.listen(config.port, () => {
  console.log(`Listening on port ${config.port}`);
  // Never log the secret link outside local development.
  if (!config.isProduction) console.log(`Shared link: http://localhost:${config.port}/${config.sharedLinkUrlSegment}/`);
});

const shutdown = (signal: string) => {
  console.log(`${signal} received, shutting down`);
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
