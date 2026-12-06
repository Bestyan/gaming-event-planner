import { timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler, type Express, type Response } from 'express';
import helmet from 'helmet';
import type { Config } from './config.ts';
import { adminRoutes, detectAdmin } from './routes/admin.ts';
import { boardGameRoutes } from './routes/board-games.ts';
import { listRoutes } from './routes/lists.ts';
import type { Dependencies } from './routes/render.ts';

const notFound = (response: Response) => response.status(404).type('text/plain').send('Not found');

export function createApp(config: Config, dependencies: Dependencies): Express {
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', join(import.meta.dirname, 'views'));
  // Render terminates TLS in front of the app; trust its single proxy hop for client IPs (rate limiting).
  if (config.isProduction) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        // Browsers would otherwise upgrade form posts to https on plain-http local runs.
        directives: { upgradeInsecureRequests: config.isProduction ? [] : null },
      },
      strictTransportSecurity: config.isProduction,
    }),
  );
  app.use((_request, response, next) => {
    response.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    next();
  });

  app.get('/robots.txt', (_request, response) => {
    response.type('text/plain').send('User-agent: *\nDisallow: /\n');
  });
  // Liveness probe for the hosting platform; reveals nothing about the app.
  app.get('/healthz', (_request, response) => {
    response.set('Cache-Control', 'no-store').type('text/plain').send('ok');
  });
  app.use('/static', express.static(join(import.meta.dirname, 'public'), { maxAge: config.isProduction ? '1h' : 0 }));

  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  app.use(cookieParser(config.sessionCookieSigningKey));

  // Everything else lives under the secret shared-link URL segment; any other path is a plain 404.
  const expectedUrlSegment = Buffer.from(config.sharedLinkUrlSegment);
  app.use(
    '/:urlSegment',
    (request, response, next) => {
      const rawUrlSegment = request.params.urlSegment;
      const givenUrlSegment = Buffer.from(typeof rawUrlSegment === 'string' ? rawUrlSegment : '');
      if (
        givenUrlSegment.length !== expectedUrlSegment.length ||
        !timingSafeEqual(givenUrlSegment, expectedUrlSegment)
      ) {
        return notFound(response);
      }
      response.locals.base = `/${config.sharedLinkUrlSegment}`;
      next();
    },
    detectAdmin,
    adminRoutes(config, dependencies),
    boardGameRoutes(dependencies),
    listRoutes(dependencies),
  );

  app.use((_request, response) => notFound(response));

  const errorHandler: ErrorRequestHandler = (error, _request, response, next) => {
    const status =
      typeof error?.status === 'number' && error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error(error);
    if (response.headersSent) return next(error);
    response
      .status(status)
      .type('text/plain')
      .send(status === 500 ? 'Something went wrong. Please try again.' : 'Bad request');
  };
  app.use(errorHandler);

  return app;
}
