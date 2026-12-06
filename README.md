# Gaming Event Planner

Organizer tool for a gaming event: board game rounds (with waitlists), a Mario Kart tournament and a pizza order.
Requirements live in [app.md](app.md).

## Stack

- Node.js ≥ 22.18 running TypeScript directly (native type stripping, no build step)
- Express 5 with server-rendered EJS templates and a little progressive-enhancement JavaScript
- PostgreSQL via `pg` with plain SQL migrations in [migrations/](migrations) (applied automatically on startup)

## Run locally

Prerequisites: Node.js ≥ 22.18 and Docker.

```sh
npm install
cp .env.example .env          # then fill in the secrets
npm run generate-secrets      # prints random values to paste into .env
npm run database:up           # starts Postgres in Docker
npm run dev                   # starts the app with auto-reload
```

The console prints the shared link, e.g. `http://localhost:3000/<SHARED_LINK_URL_SEGMENT>/`. Every other URL returns 404.

`.env` holds the real secrets and is git-ignored; only the [.env.example](.env.example) template is committed.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` / `npm start` | Start the app (with / without watch mode) |
| `npm run migrate` | Apply pending migrations without starting the app |
| `npm run database:up` / `npm run database:down` | Start / stop the local Postgres container |
| `npm run generate-secrets` | Print random values for `.env` |
| `npm test` | Unit tests (`node --test`) |
| `npm run typecheck` | TypeScript type check |

## Project layout

```
migrations/          Versioned SQL migrations (001_*.sql, ...)
src/config.ts        Environment validation
src/database/        Pool, migration runner, repositories (all SQL lives here)
src/domain/          Pure logic: validation/sanitizing, roster/waitlist split, export format
src/routes/          Express routers per feature + page rendering
src/views/           EJS templates
src/public/          Static CSS and JavaScript
test/                Unit tests for src/domain
```

## Deployment (Render + Supabase)

Deployment is manual: **Actions → Deploy to Render → Run workflow** ([deploy.yml](.github/workflows/deploy.yml)). The workflow:

1. runs the typecheck and unit tests,
2. builds the [Dockerfile](Dockerfile) and pushes `docker.io/bestyan/apps:gaming-event-planner-<commit>` (and `…-latest`),
3. replaces **all** environment variables of the Render service with the values from the repository secrets,
4. deploys exactly the pushed image tag via the Render API, waits until it is live and smoke-tests `/healthz` and the 404 protection.

Migrations run automatically when the app starts.

### One-time setup

1. **Supabase**: create a project. From *Connect*, copy the **session pooler** connection string (host `aws-0-<region>.pooler.supabase.com`, port `5432`). Don't use the direct connection, because it is IPv6-only and Render has no outbound IPv6. Don't use transaction mode (port 6543) either, because the migration lock needs a session. From *Database Settings → SSL Configuration*, download the CA certificate.
2. **Docker Hub**: create an access token with *Read & Write* scope for the workflow. If `bestyan/apps` is private, also create a *Read-only* token for Render.
3. **Render**: run the workflow once with **"Deploy to Render" unticked**; this only builds and pushes the image and needs just the two Docker Hub secrets. Then create a **Web Service → Existing image** with image `docker.io/bestyan/apps:gaming-event-planner-latest`. If the repository is private, add a registry credential using the read-only token. Set the health check path to `/healthz`. Copy the service ID (`srv-…`) from the dashboard URL and create an API key under *Account settings → API keys*.
4. **GitHub → Settings → Secrets and variables → Actions → Repository secrets**:

| Secret | Value |
| --- | --- |
| `DOCKERHUB_USERNAME` | Docker Hub user (`bestyan`) |
| `DOCKERHUB_TOKEN` | Docker Hub access token (read & write) |
| `RENDER_API_KEY` | Render API key |
| `RENDER_SERVICE_ID` | Render service ID (`srv-…`) |
| `DATABASE_CONNECTION_STRING` | Supabase session pooler connection string |
| `DATABASE_CA_CERTIFICATE` | Contents of the Supabase CA certificate (PEM) |
| `SHARED_LINK_URL_SEGMENT` | Secret URL segment of the shared link (`npm run generate-secrets`) |
| `ADMIN_PASSWORD` | Admin mode password |
| `SESSION_COOKIE_SIGNING_KEY` | Key for signing the admin session cookie |

Don't edit environment variables in the Render dashboard; the next deploy overwrites them. The shared link is `https://<service>.onrender.com/<SHARED_LINK_URL_SEGMENT>/`.

On Render's free plan the service sleeps after about 15 minutes without traffic, so the first request after a pause can take up to a minute.
