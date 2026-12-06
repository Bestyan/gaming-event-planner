---
name: nodejs-database-app
description: Build a Node.js + TypeScript web app with a PostgreSQL database layer (server-rendered Express, plain SQL migrations, validated configuration and secrets, unit tests). Use when creating or extending a small Node.js web app backed by Postgres (for example Supabase), including local setup with Docker, secret handling and deployment.
metadata:
  reference-stack: "Express 5, EJS, pg, PostgreSQL (Supabase), Docker, Render, GitHub Actions"
  reference-implementation: "gaming-event-planner"
---

# Node.js app with a database layer

Opinionated recipe for small-to-medium Node.js web apps that persist everything in PostgreSQL.
Follow the steps in order; each step should leave the app runnable.

## 0. Naming: no abbreviations

Write names out in full, everywhere: variables, parameters, functions, files, directories, CSS classes and custom properties, environment variables, secrets, database objects, script names, comments and user-facing text.

- Write `request`, `response`, `error`, `registration`, `element`, `directory`, `parameters`, `dependencies`, `certificate`, `database`, `bidirectional`, `characters`, `background`, `visually-hidden`, `metadata`, `reference`, `environment variables`.
- Never write `req`, `res`, `err`, `reg`, `el`, `dir`, `params`, `deps`, `cert`, `db`, `bidi`, `chars`, `bg`, `sr-only`, `meta`, `ref`, `env vars`, `cfg`, `ctx`, `msg`, `btn`, `dlg`, `tmp`, `fn`, `opts`, `args`.
- Name single-letter lambda parameters after what they hold (`(entry) => …`, `(row) => …`), not `e`, `r`, `t`, `f`.
- Use the long form of command-line flags whenever one exists: `curl --silent --show-error --output … --write-out … --request POST --header …`, `jq --null-input --raw-output`, `docker compose up --detach --wait`, `docker run --volume … --workdir …`, `rm --force`, `wget --quiet --output-document=-`, `pg_isready --username … --dbname …`.

**Abbreviations that are fine** because they are universally known or fixed by a standard:
- Acronyms and initialisms: `id`, `URL`, `HTTP(S)`, `HTML`, `CSS`, `JSON`, `SQL`, `API`, `IP`, `TLS`, `SSL`, `PEM`, `CA` (certificate authority), `UTF-8`, `NFC`, `SVG`, `CRUD`, `LTS`, `HSTS`, `CI`, `npm`.
- Everyday short forms: `min`/`max`, `ms` (milliseconds), `app`, `config`, `env` (including the `.env` file and `process.env`), `admin`, `src`, and the `dev` npm script.
- Fixed by a language, library or tool, so they can't be renamed: CSS units (`px`, `rem`, `dvh`), HTML tags and attributes (`ol`, `li`, `dl`, `dt`, `dd`, `aria-*`), library options (`windowMs`, `maxAge`, the `ca` option of `ssl`, `sslmode`, `uselibpqcompat`), shell test operators (`[ -n … ]`, `[ -z … ]`), the system directory `/tmp`, signal names (`SIGTERM`), and Postgres identifiers such as `POSTGRES_DB`.
- Latin abbreviations such as "e.g." and "i.e." in comments and documentation.

When unsure, write the full word. Finish every iteration by searching the code for abbreviations and listing for the user which ones were replaced and which were kept.

## 1. Clarify requirements first

Before writing code, read the requirements and ask about anything ambiguous. Typical gaps:

- Validation rules: required versus optional, maximum lengths, numeric ranges, cross-field rules (minimum ≤ maximum), uniqueness and whether it is case-insensitive.
- State transitions: what happens to dependent data when a limit changes or an item is deleted (waitlists, cascades).
- Concurrency and visibility: how users see each other's changes (manual reload, polling, realtime).
- Access model: login versus secret link, administrator capabilities, session lifetime.
- Copy-paste errors between similar sections of the specification.

Write the answers back into the requirements file so it remains the single source of truth.

## 2. Project setup

- `package.json` with `"type": "module"`, `"private": true` and `engines.node >= 22.18`.
- Run TypeScript **natively** with Node's type stripping, so there's no build step and no `tsx`/`ts-node`:
  - `tsconfig.json`: `noEmit`, `allowImportingTsExtensions`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `module`/`moduleResolution: NodeNext`, `strict`, `noUncheckedIndexedAccess`.
  - Import local files with the `.ts` extension; use `import type` for types; no enums, namespaces or constructor parameter properties.
  - Type-check with `tsc --noEmit` as a separate script.
- Load `.env` files with Node, not dotenv: `node --env-file-if-exists=.env src/server.ts`.
- Dependencies: `express`, `ejs` (or another template engine), `pg`, `helmet`, `cookie-parser`, `express-rate-limit`; development: `typescript`, `@types/*`.
- Install packages with `npm install` (don't hand-write versions), then check the installed major versions' APIs before you use them.

Standard scripts: `dev` (`--watch`), `start`, `migrate`, `database:up`/`database:down` (docker compose), `generate-secrets`, `typecheck`, `test` (`node --test "test/**/*.test.ts"`).

## 3. Secrets and configuration

- Commit a **`.env.example` template** listing every required variable with a comment explaining format and constraints. Never put real values in it.
- Give every variable a descriptive name that says what it is, for example `DATABASE_CONNECTION_STRING`, `SHARED_LINK_URL_SEGMENT`, `SESSION_COOKIE_SIGNING_KEY`, `DATABASE_CA_CERTIFICATE`. Avoid generic names such as `DATABASE_URL`, `ACCESS_TOKEN`, `SESSION_SECRET`. The same names are used for the repository secrets in the deployment workflow.
- `.gitignore` must contain `.env`, `.env.*` and `!.env.example`. Verify with `git check-ignore --verbose .env`.
- Provide `scripts/generate-secrets.ts` that prints random values (`crypto.randomBytes(n).toString('base64url')`).
- `src/config.ts` validates all variables at startup (presence, length, format) and fails fast with a message listing every problem. Nothing else reads `process.env`.
- Never log secrets. If a secret link must be printed for local convenience, only print it when `NODE_ENV !== 'production'`.
- In production the variables are injected by the host (for example repository secrets → deployment workflow → host environment variables).

## 4. Database layer

- Use **`pg` directly with parameterized queries** (`$1, $2, …`). Never build SQL from user input by concatenation.
- Put database code in `src/database/` (not `src/db/`).
- **Migrations**: versioned plain SQL files `migrations/NNN_description.sql`, applied in filename order by a small runner that:
  - takes `pg_advisory_lock` so concurrent instances don't race,
  - records applied files in a `schema_migrations` table,
  - runs each file in its own transaction.
  Run migrations on startup and also expose `npm run migrate` (script file `run-migrations.ts`). Never edit an applied migration; add a new one.
- Put constraints **in the schema** as the last line of defense: `NOT NULL`, `CHECK (char_length(x) BETWEEN 1 AND 50)`, range checks, cross-column checks, foreign keys with explicit `ON DELETE`.
- Case-insensitive uniqueness: `CREATE UNIQUE INDEX … ON table_name (lower(name))`, scoped with the parent key where needed. Let the database enforce it and map error code `23505` to a friendly validation error (`23503` = foreign key violation → "parent no longer exists").
- Use `integer GENERATED ALWAYS AS IDENTITY` ids (pg returns `int8` as strings; `int4` as numbers).
- Prefer **deriving state from data** over storing it, for example waitlist = registrations ordered by id beyond `max_players`. That makes rebalancing automatic and race-free.
- Repositories (one class per aggregate) own all SQL and return plain objects or discriminated results (`'ok' | 'not-found' | 'duplicate' | …`). Route handlers never contain SQL.
- Use a `withTransaction(pool, work)` helper when a check and its write must be atomic (for example `SELECT … FOR SHARE` on a flag row, then mutate).
- For confirm-to-delete flows, delete with `WHERE id = $1 AND name = $2` so a concurrent rename can't be deleted blindly.
- Local database: `docker-compose.yml` with a service named `database`, running the same major Postgres version as production, bound to `127.0.0.1`, with a healthcheck so `docker compose up --detach --wait` works.

## 5. Domain logic and validation

- Keep pure logic in `src/domain/` (no Express, no database) so it is trivially unit-testable.
- Sanitize every text input: `toWellFormed()` (valid UTF-8), `normalize('NFC')`, normalize newlines, strip control characters (keep `\n` only for multiline fields) and bidirectional override characters, then `trim()`.
- Measure lengths in code points (`[...text].length`) to match Postgres `char_length`.
- Validators return `{ ok: true, value, values } | { ok: false, errors, values }` so forms can be re-rendered with sanitized values and per-field errors.
- Numeric fields: accept only `/^\d+$/`, then range-check.

## 6. Web layer (server-rendered)

- `createApp(config, dependencies)` builds the Express app (testable); `server.ts` wires the pool, runs migrations, listens, and handles `SIGTERM`/`SIGINT` gracefully (close server, then `pool.end()`).
- Security middleware:
  - `helmet()`. Disable HSTS and the Content Security Policy `upgrade-insecure-requests` directive outside production, otherwise local http form posts break.
  - `express.urlencoded({ extended: false, limit: '20kb' })`.
  - Administrator authentication: compare passwords with `timingSafeEqual` on SHA-256 digests, rate-limit login, and use a signed `httpOnly`, `sameSite: 'strict'` cookie (`secure` in production). Omit `maxAge` for "until the browser closes".
- **Secret-link access** (no login): mount everything under `/:urlSegment`, compare with `timingSafeEqual`, return a plain 404 otherwise. Add `X-Robots-Tag: noindex`, a `<meta name="robots" content="noindex">` tag, `Referrer-Policy: no-referrer` and a `robots.txt` with `Disallow: /`.
- Forms: POST, then redirect with 303 on success. On validation or conflict errors, re-render the page with status 400/409, the submitted values and field errors, and reopen the relevant form.
- Edit/delete actions as icon buttons (inline SVG pen/trashcan with `aria-label`) next to the item title. They open a `<dialog>` via native invoker commands (`commandfor` + `command="show-modal"`), with a tiny JavaScript fallback for older browsers. Render the dialog with `open` when its form has errors, and let the script upgrade it to a modal.
- Placeholder-only fields still need an accessible label (visually hidden `.visually-hidden` span).
- Watch CSS specificity: generic `button.danger`/`button` styles override a lone `.icon-button` class, so qualify icon button rules (`button.icon-button`).
- **Mobile first** (people use these apps on their phones):
  - Viewport meta tag.
  - Form controls ≥ 16px font, otherwise iOS zooms in on focus.
  - Tap targets ≥ 40–44px (pad icon buttons, use negative margins to keep rows compact).
  - No horizontal scrolling down to 320px width: tabs share the width instead of scrolling, label/value pairs stack, and long names use `overflow-wrap: anywhere`.
  - Keep icons attached to their text by wrapping the text in its own `min-width: 0` flex item and making the icons `flex-shrink: 0`.
  - Dialogs: `width: calc(100vw - 1.5rem)`, `max-height` in `dvh`.
  - Verify at 320px and ~390px widths by measuring `scrollWidth` versus `clientWidth` and element bounding boxes, not only screenshots.
- Templates escape all output (`<%= %>`). Use `<%- %>` only for `include`. Pass every parameter a partial uses, because EJS throws on undefined variables.
- Progressive-enhancement JavaScript in a static file (the Content Security Policy blocks inline scripts):
  - GitHub-style "type the name to confirm removal", with the server re-checking it.
  - Polling auto-refresh that swaps a `#live` container, but pauses while a form has unsaved input (`value !== defaultValue`) or focus, or a `<details>`/`<dialog>` is open. Reset a dialog's form when it closes.
- Final catch-all 404 handler and an error handler that logs 500s and never leaks stack traces.

## 7. Testing

- Unit-test the pure domain modules with `node:test` + `node:assert/strict`, running `.ts` files directly.
- Cover validation edge cases (empty/whitespace, maximum length with multibyte characters, ranges, cross-field rules), sanitizing, state derivation (waitlist promotion and demotion) and export formats.
- Before calling an iteration done: `npm run typecheck`, `npm test`, then start the database and the app and smoke-test the main flows over HTTP (including 404 for wrong URL segments and conflict paths).

## 8. Deployment (reference: Docker Hub → Render, database on Supabase)

**Image** (`Dockerfile`, `.dockerignore`):
- `node:<current LTS>-alpine`. A `dependencies` stage runs `npm ci --omit=dev --ignore-scripts`; the runtime stage copies `node_modules`, `package.json`, `migrations/` and `src/`. No build stage is needed with native type stripping.
- `ENV NODE_ENV=production PORT=10000`, `USER node`, a `HEALTHCHECK` against `/healthz` (use `wget --quiet --output-document=-`, which works with the BusyBox `wget` on alpine), and `CMD ["node", "src/server.ts"]` so SIGTERM reaches Node directly.
- Use an allowlist `.dockerignore` (`*` then `!package.json`, `!package-lock.json`, `!migrations/`, `!src/`) so `.env` can never end up in the build context.

**App changes for production:**
- `app.set('trust proxy', 1)` in production. Without it, `express-rate-limit` keys every client by the proxy IP and logs `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`.
- `/healthz` returns `ok` outside the secret URL segment. It must not reveal anything else.
- The cookie `secure` flag and HSTS are only enabled when `NODE_ENV=production`.
- Don't log the secret link in production.

**Database TLS (node-postgres):**
- Settings parsed from the connection string *override* the `ssl` pool option.
- pg 8 treats `sslmode=require` as `verify-full`, so managed databases with a private certificate authority (Supabase) fail with "unable to verify the first certificate".
- Support an optional `DATABASE_CA_CERTIFICATE` (PEM; convert escaped `\n` back to real newlines). When it is set, strip `ssl*` parameters from the URL and use `ssl: { ca, rejectUnauthorized: true }`.
- In production, fail fast unless a certificate authority certificate is set or the URL has an explicit TLS `sslmode`.

**Supabase from Render:**
- Render has no outbound IPv6, so use the **shared pooler in session mode** (`aws-0-<region>.pooler.supabase.com:5432`).
- Don't use the direct connection, which is IPv6-only without the paid add-on.
- Don't use transaction mode (port 6543) when the app relies on session features such as `pg_advisory_lock` for migrations.

**Workflow** (`.github/workflows/deploy.yml`, `workflow_dispatch` only, `concurrency` guard):
1. Job `test`: `npm ci`, typecheck, unit tests.
2. Check that the required secrets are set; report the missing names, never the values.
3. Build and push with `docker/build-push-action`:
   - `platforms: linux/amd64`, `provenance: false`, GitHub Actions cache;
   - an immutable tag `<app>-<short commit hash>` plus `<app>-latest`, in a shared repository (`bestyan/apps`) with an app-name tag prefix.
4. Sync environment variables from repository secrets to Render with `PUT /v1/services/{id}/env-vars`:
   - this **replaces all** of the service's environment variables, so the repository secrets stay the single source of truth;
   - build the JSON with `jq` reading `env[...]`, skipping empty optional values;
   - the response echoes the values, so print it only on errors.
5. `POST /v1/services/{id}/deploys` with `{ "imageUrl": "docker.io/<user>/<repository>:<tag>" }`:
   - host, repository and name must match the image configured on the service; only the tag may differ;
   - a 202 response has no body, so read the newest deploy instead.
6. Poll `GET /v1/services/{id}/deploys/{deployId}` until `live`. Fail on `build_failed`, `update_failed`, `pre_deploy_failed`, `canceled` or `deactivated`.
7. Smoke test: read the URL from `GET /v1/services/{id}` (`.serviceDetails.url`), then check `/healthz` returns `ok` and `/` returns 404.
8. Offer a `deploy: false` input that only builds and pushes. Render needs the image to exist before an image-backed service can be created.

**Verify locally before the first real deploy:**
- Build the image.
- Start a Postgres with `--ssl=on` and a server certificate signed by a throwaway certificate authority (generate it with openssl in an alpine container), and run the container with `NODE_ENV=production`. Check that:
  - it refuses to start without TLS configuration,
  - it fails with the wrong certificate authority,
  - it connects with the right certificate authority (`pg_stat_ssl` shows TLS),
  - `/healthz` returns `ok`, the administrator cookie is `Secure`, `docker stop` shuts down gracefully,
  - no rate-limiter warnings appear in the log.
- Lint the workflow with `docker run --rm --volume "$PWD:/repository" --workdir /repository rhysd/actionlint:latest`.
