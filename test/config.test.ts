import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../src/config.ts';
import { poolOptions } from '../src/database/pool.ts';

const PEM = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
const baseEnv = {
  DATABASE_CONNECTION_STRING: 'postgres://u:p@database.example.com:5432/postgres',
  SHARED_LINK_URL_SEGMENT: 'a'.repeat(32),
  ADMIN_PASSWORD: 'b'.repeat(12),
  SESSION_COOKIE_SIGNING_KEY: 'c'.repeat(32),
};

describe('loadConfig database TLS', () => {
  it('allows a plain local connection outside production', () => {
    assert.equal(loadConfig(baseEnv).isProduction, false);
  });

  it('requires TLS for the database in production', () => {
    assert.throws(() => loadConfig({ ...baseEnv, NODE_ENV: 'production' }), /must use TLS/);
    const withSslMode = {
      ...baseEnv,
      NODE_ENV: 'production',
      DATABASE_CONNECTION_STRING: `${baseEnv.DATABASE_CONNECTION_STRING}?sslmode=verify-full`,
    };
    assert.ok(loadConfig(withSslMode).isProduction);
    assert.ok(loadConfig({ ...baseEnv, NODE_ENV: 'production', DATABASE_CA_CERTIFICATE: PEM }).isProduction);
  });

  it('restores escaped newlines in the CA certificate and rejects non-PEM values', () => {
    const escaped = PEM.replaceAll('\n', '\\n');
    assert.equal(loadConfig({ ...baseEnv, DATABASE_CA_CERTIFICATE: escaped }).databaseCaCertificate, PEM);
    assert.throws(
      () => loadConfig({ ...baseEnv, DATABASE_CA_CERTIFICATE: 'not a certificate' }),
      /PEM certificate/,
    );
  });
});

describe('poolOptions', () => {
  it('passes the URL through unchanged without a CA certificate', () => {
    const url = `${baseEnv.DATABASE_CONNECTION_STRING}?sslmode=verify-full`;
    assert.deepEqual(poolOptions(url), { connectionString: url });
  });

  it('replaces TLS parameters in the URL with strict verification against the CA', () => {
    const options = poolOptions(`${baseEnv.DATABASE_CONNECTION_STRING}?sslmode=require&application_name=app`, PEM);
    assert.equal(options.connectionString, `${baseEnv.DATABASE_CONNECTION_STRING}?application_name=app`);
    assert.deepEqual(options.ssl, { ca: PEM, rejectUnauthorized: true });
  });
});
