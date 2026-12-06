export interface Config {
  port: number;
  databaseConnectionString: string;
  /** PEM CA certificate for verifying the database server (e.g. Supabase's root CA). */
  databaseCaCertificate: string | undefined;
  sharedLinkUrlSegment: string;
  adminPassword: string;
  sessionCookieSigningKey: string;
  isProduction: boolean;
}

const SSL_MODES_WITH_TLS = new Set(['require', 'verify-ca', 'verify-full', 'no-verify']);

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const errors: string[] = [];
  const read = (name: string): string => {
    const value = env[name]?.trim() ?? '';
    if (!value) errors.push(`${name} is required`);
    return value;
  };

  const isProduction = env.NODE_ENV === 'production';
  const databaseConnectionString = read('DATABASE_CONNECTION_STRING');
  // Secrets stores sometimes turn newlines into literal "\n"; PEM parsing needs real ones.
  const databaseCaCertificate = env.DATABASE_CA_CERTIFICATE?.trim().replaceAll('\\n', '\n') || undefined;
  const sharedLinkUrlSegment = read('SHARED_LINK_URL_SEGMENT');
  const adminPassword = read('ADMIN_PASSWORD');
  const sessionCookieSigningKey = read('SESSION_COOKIE_SIGNING_KEY');

  if (databaseConnectionString) {
    let sslMode: string | null = null;
    try {
      sslMode = new URL(databaseConnectionString).searchParams.get('sslmode');
    } catch {
      errors.push('DATABASE_CONNECTION_STRING must be a valid postgres:// URL');
    }
    if (isProduction && !databaseCaCertificate && !SSL_MODES_WITH_TLS.has(sslMode ?? '')) {
      errors.push(
        'In production the database connection must use TLS: set DATABASE_CA_CERTIFICATE or add ?sslmode=verify-full',
      );
    }
  }
  if (databaseCaCertificate && !databaseCaCertificate.includes('-----BEGIN CERTIFICATE-----')) {
    errors.push('DATABASE_CA_CERTIFICATE must be a PEM certificate (-----BEGIN CERTIFICATE----- ...)');
  }

  if (sharedLinkUrlSegment && !/^[A-Za-z0-9_-]{32,}$/.test(sharedLinkUrlSegment)) {
    errors.push('SHARED_LINK_URL_SEGMENT must be at least 32 characters of A-Z a-z 0-9 _ -');
  }
  if (adminPassword && adminPassword.length < 12) {
    errors.push('ADMIN_PASSWORD must be at least 12 characters');
  }
  if (sessionCookieSigningKey && sessionCookieSigningKey.length < 32) {
    errors.push('SESSION_COOKIE_SIGNING_KEY must be at least 32 characters');
  }

  const port = Number(env.PORT?.trim() || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push('PORT must be a valid port number');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid configuration (see .env.example):\n  - ${errors.join('\n  - ')}`);
  }

  return {
    port,
    databaseConnectionString,
    databaseCaCertificate,
    sharedLinkUrlSegment,
    adminPassword,
    sessionCookieSigningKey,
    isProduction,
  };
}
