import pg from 'pg';

const SSL_URL_PARAMETERS = ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat'];

/**
 * pg lets TLS settings in the connection string override the `ssl` option, so when a CA
 * certificate is given, the URL's own TLS parameters are removed in favour of strict verification.
 */
export function poolOptions(connectionString: string, caCertificate?: string): pg.PoolConfig {
  if (!caCertificate) return { connectionString };
  const url = new URL(connectionString);
  for (const parameter of SSL_URL_PARAMETERS) url.searchParams.delete(parameter);
  return { connectionString: url.toString(), ssl: { ca: caCertificate, rejectUnauthorized: true } };
}

export function createPool(connectionString: string, caCertificate?: string): pg.Pool {
  const pool = new pg.Pool({ ...poolOptions(connectionString, caCertificate), max: 5 });
  pool.on('error', (error) => console.error('Unexpected idle database client error', error));
  return pool;
}

export async function withTransaction<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === '23505';
}

export function isForeignKeyViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === '23503';
}
