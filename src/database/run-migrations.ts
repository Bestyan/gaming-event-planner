import { loadConfig } from '../config.ts';
import { migrate } from './migrate.ts';
import { createPool } from './pool.ts';

const config = loadConfig();
const pool = createPool(config.databaseConnectionString, config.databaseCaCertificate);
try {
  const applied = await migrate(pool);
  console.log(applied.length ? `Applied migrations: ${applied.join(', ')}` : 'Database is up to date');
} finally {
  await pool.end();
}
