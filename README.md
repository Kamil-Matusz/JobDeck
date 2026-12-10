<div align="center">

<img src="web/public/favicon.svg" alt="JobDeck logo" width="88" height="88">

# JobDeck

**A private, single-user job application tracker with CVs stored on your own Google Drive.**

[![CI](https://github.com/Kamil-Matusz/JobDeck/actions/workflows/ci.yml/badge.svg)](https://github.com/Kamil-Matusz/JobDeck/actions/workflows/ci.yml)
![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)

[Features](#features) • [Architecture](#architecture) • [Getting started](#getting-started) • [Development](#development) • [Deployment](#deployment)

</div>

JobDeck keeps your job search in one place: the companies you watch, the offers you apply to, how each application moves through the recruitment stages, and which CV you sent. It is built for exactly one user: only the Google account you allow can sign in, and the app can only see the files it created on your Drive.

## Features

- **Kanban board and table.** Drag offers between stages (`saved` → `applied` → `hr_interview` → `tech_interview` → `offer`, ending in `rejected` or `withdrawn`), or browse them in a table filtered by status. Every status change is kept in the offer's history.
- **Companies.** Store careers page links and mark when you last checked each one for new openings.
- **CV library on Google Drive.** Upload PDFs (up to 4 MB) to a `JobDeck/CV` folder, name them before upload, attach one to each offer, and delete them to the Drive trash.
- **Archiving.** Archive finished offers one by one or all at once, optionally trashing the offer's CV when no other offer uses it.
- **Duplicate detection.** Adding an offer whose URL already exists points you to the existing one.
- **Polish and English UI**, with layouts that work on a phone.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/status-flow-dark.svg">
  <img src="docs/diagrams/status-flow.svg" alt="Application stages: saved, applied, HR interview, tech interview and offer; any stage can end as rejected or withdrawn, and finished offers can be archived" width="100%">
</picture>

> [!NOTE]
> JobDeck requests only the [`drive.file`](https://developers.google.com/workspace/drive/api/guides/api-specific-auth#drive-scopes) scope, so it never has access to the rest of your Drive. The Google refresh token is stored encrypted with Fernet.

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/architecture-dark.svg">
  <img src="docs/diagrams/architecture.svg" alt="JobDeck architecture: the browser reaches the React web app and, through a same-origin /api rewrite on Vercel, the FastAPI API, which talks to PostgreSQL, Google sign-in and Google Drive (drive.file scope only)" width="100%">
</picture>

The repository is a monorepo with two independently deployed apps:

| Path | Stack |
| --- | --- |
| [`api/`](api) | Python 3.12, FastAPI, SQLModel, Alembic, Authlib, Google API client, pytest + Testcontainers |
| [`web/`](web) | React 19, TypeScript 7, Vite 8, Tailwind 4 + shadcn/ui, TanStack Query, dnd-kit, react-i18next, Vitest + MSW |
| [`docs/`](docs) | Design specs and implementation plans (in Polish) |

Every backend route lives under `/api`, and the browser always talks to a single origin: Vite proxies `/api` to the API locally, and a Vercel rewrite does the same in production. That means no CORS and plain same-origin session cookies.

### Modules at a glance

<img src="docs/diagrams/architecture-overview.svg" alt="JobDeck at a glance: the React frontend reaches the FastAPI auth, offers, companies and CV modules through a single-origin Vercel rewrite; auth and CV uploads go through a Google integration module, on top of PostgreSQL, Google OAuth, Google Drive, Vercel, GitHub Actions and Docker" width="100%">

### Layers in detail

<img src="docs/diagrams/architecture-layers.svg" alt="JobDeck architecture by layer: React views call the FastAPI backend over same-origin HTTPS; the backend validates requests, applies domain logic and persists to PostgreSQL, and its Google integration handles OAuth login, the Fernet-encrypted refresh token and CV uploads to a JobDeck/CV folder on Google Drive with the drive.file scope" width="100%">

## Getting started

### Prerequisites

- [Docker](https://www.docker.com/) with Compose (runs PostgreSQL and the API; there is no local Python)
- [Node.js 22](https://nodejs.org/)
- A Google Cloud OAuth client, to sign in (see [Google Cloud setup](#google-cloud-setup))

### Run locally

1. Configure and start the database and API:

   ```bash
   cd api
   cp .env.example .env    # then fill in the Google values and ALLOWED_EMAIL
   docker compose up -d
   docker compose run --rm api uv run alembic upgrade head
   ```

   The API now runs with auto-reload, and its OpenAPI docs are at <http://localhost:8000/api/docs>.

2. Start the frontend in a second terminal:

   ```bash
   cd web
   npm install
   npm run dev
   ```

3. Open <http://localhost:5173> and sign in with the Google account set in `ALLOWED_EMAIL`.

### Configuration

The API reads `api/.env`:

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL URL. Docker Compose overrides it for the `api` service. |
| `SESSION_SECRET` | Key that signs the session cookie. |
| `FERNET_KEY` | Key that encrypts the Google refresh token. |
| `COOKIE_SECURE` | `true` in production (HTTPS-only cookies), `false` locally. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth client credentials. |
| `ALLOWED_EMAIL` | The only Google account allowed to sign in. |
| `PUBLIC_BASE_URL` | URL where the frontend is served. The OAuth callback is `<PUBLIC_BASE_URL>/api/auth/callback`. |

Generate the two secrets inside the API container:

```bash
docker compose run --rm api uv run python -c "import secrets; print(secrets.token_urlsafe(48))"
docker compose run --rm api uv run python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

> [!IMPORTANT]
> With `COOKIE_SECURE=true` the API refuses to start unless `SESSION_SECRET` has at least 32 characters and `FERNET_KEY` is a valid Fernet key.

### Google Cloud setup

1. Create a project in the [Google Cloud Console](https://console.cloud.google.com/) and enable the **Google Drive API**.
2. Configure an **External** OAuth consent screen with the scopes `openid`, `email`, `profile` and `.../auth/drive.file`.
3. Create an OAuth client of type **Web application** with the redirect URI `http://localhost:5173/api/auth/callback` (and your production URL, if any).

> [!WARNING]
> Publish the consent screen (**In production**). While it stays in **Testing**, Google expires the refresh token after 7 days and you will have to reconnect Drive every week.

## Development

### API

Run everything from `api/` through the `api` Compose service:

```bash
docker compose run --rm api uv run pytest                                  # all tests
docker compose run --rm api uv run pytest tests/test_health.py -v          # one file
docker compose run --rm api sh -c "uv run ruff check . && uv run ruff format --check ."
docker compose run --rm api uv add <package>                               # add a dependency
docker compose run --rm api uv run alembic revision --autogenerate -m "msg"
```

Tests start their own `postgres:16` container with Testcontainers, so they never touch your dev database. Google Drive is replaced by a fake client in tests.

### Web

Run from `web/`:

```bash
npm test             # Vitest
npm run lint         # oxlint
npm run typecheck    # tsc -b
npm run build
npm run gen:api      # regenerate src/api/schema.d.ts from the running API's OpenAPI
```

> [!TIP]
> Never hardcode user-facing text in components. Add the key to `web/src/i18n/pl.ts` and its translation to `web/src/i18n/en.ts`; a missing English key fails `npm run typecheck`.

### Continuous integration

[GitHub Actions](.github/workflows/ci.yml) runs the API job only when `api/` changes and the web job only when `web/` changes. The API job lints, runs the tests, and also runs `alembic upgrade head && alembic check` against a real PostgreSQL to catch missing migrations.

## Deployment

JobDeck runs as two [Vercel](https://vercel.com/) projects connected to this repository, with a managed PostgreSQL such as [Neon](https://neon.tech/):

| Project | Root directory | Notes |
| --- | --- | --- |
| `api` | `api` | Entry point `app.main:app`. Set every variable from [Configuration](#configuration), with `COOKIE_SECURE=true` and `PUBLIC_BASE_URL` set to the `web` URL. |
| `web` | `web` | [`vercel.json`](web/vercel.json) rewrites `/api/*` to the `api` project. Replace the placeholder destination with your API URL. |

Apply migrations to the production database before the first deploy:

```bash
docker compose run --rm -e DATABASE_URL="<production-url>" api uv run alembic upgrade head
```

The full step-by-step deployment checklist is Task 12 of the [implementation plan](docs/plans/2026-12-01-jobdeck.md).
