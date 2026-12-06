import { randomBytes } from 'node:crypto';

const secret = (bytes: number) => randomBytes(bytes).toString('base64url');

console.log('# Paste into .env');
console.log(`SHARED_LINK_URL_SEGMENT=${secret(24)}`);
console.log(`ADMIN_PASSWORD=${secret(15)}`);
console.log(`SESSION_COOKIE_SIGNING_KEY=${secret(48)}`);
