import { createHash, timingSafeEqual } from 'node:crypto';
import { type CookieOptions, type RequestHandler, Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Config } from '../config.ts';
import { type Dependencies, isTabKey, renderTab, type TabKey, tabUrl } from './render.ts';

const ADMIN_COOKIE = 'admin';
const ADMIN_COOKIE_VALUE = 'enabled';

/** Constant-time comparison that does not leak the length of the secret. */
export function secretsEqual(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(given), digest(expected));
}

export const detectAdmin: RequestHandler = (request, response, next) => {
  response.locals.isAdmin = request.signedCookies?.[ADMIN_COOKIE] === ADMIN_COOKIE_VALUE;
  next();
};

export function adminRoutes(config: Config, dependencies: Dependencies): Router {
  const router = Router();
  // No maxAge/expires: a session cookie, so admin mode ends when the browser is closed.
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.isProduction,
    signed: true,
    path: '/',
  };
  const returnTab = (raw: unknown): TabKey => (isTabKey(raw) ? raw : 'board-games');

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (request, response) =>
      renderTab(response, dependencies, returnTab(request.body?.returnTo), {
        status: 429,
        message: 'Too many login attempts. Please wait a few minutes and try again.',
      }),
  });

  router.post('/admin/login', loginLimiter, async (request, response) => {
    const tab = returnTab(request.body?.returnTo);
    const password = typeof request.body?.password === 'string' ? request.body.password : '';
    if (!secretsEqual(password, config.adminPassword)) {
      return renderTab(response, dependencies, tab, {
        status: 401,
        form: { id: 'admin-login', values: {}, errors: { password: 'Wrong password.' } },
      });
    }
    response.cookie(ADMIN_COOKIE, ADMIN_COOKIE_VALUE, cookieOptions);
    response.redirect(303, tabUrl(response.locals.base, tab));
  });

  router.post('/admin/logout', (request, response) => {
    const { signed: _signed, ...clearOptions } = cookieOptions;
    response.clearCookie(ADMIN_COOKIE, clearOptions);
    response.redirect(303, tabUrl(response.locals.base, returnTab(request.body?.returnTo)));
  });

  return router;
}
