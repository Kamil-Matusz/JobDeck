# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

JobDeck is a private, single-user job-application tracker: companies, offers, status history (kanban + table), and CV PDFs stored on the owner's Google Drive and attached to offers. Monorepo with two independently deployed apps: `api/` (FastAPI) and `web/` (React + Vite).

The repo is at an early scaffold stage. The source of truth for what to build next is:
- Spec: `docs/superpowers/specs/2026-12-01-jobdeck-design.md` (data model, statuses, security rules)
- Plan: `docs/superpowers/plans/2026-12-01-jobdeck.md` (Tasks 0-12 with exact endpoint contracts, test names, and file layout). Execute it task-by-task, TDD-style, as its header instructs.

Docs are in Polish; code and config comments and placeholder values are in English. The UI is bilingual (Polish default, English) via `react-i18next`: never hardcode user-facing text in components; add the key to `web/src/i18n/pl.ts` and its translation to `en.ts` (typed as `typeof pl`, so a missing key fails `tsc`).

Where the plan and the repo disagree, the repo wins: the dev database is named `jobdeck` (not `tracker`), tests use Testcontainers instead of a `*_test` database, Python runs only in Docker (no local Python/uv), and the frontend uses React 19, TypeScript 7, Vite 8, oxlint.

## Commands

API (`api/`, Python 3.12 + uv inside the `api` compose service; there is no local Python):
```bash
cd api && cp .env.example .env
docker compose up -d                    # Postgres on :5433 + API with reload on http://localhost:8000/api/docs
docker compose run --rm api uv run pytest                                  # all tests
docker compose run --rm api uv run pytest tests/test_health.py::test_health -v   # single test
docker compose run --rm api sh -c "uv run ruff check . && uv run ruff format --check ."  # lint (CI runs both)
docker compose run --rm api uv add <pkg>                                   # dependencies (updates pyproject.toml/uv.lock)
docker compose run --rm api uv run alembic revision --autogenerate -m "msg" # new migration (then ruff format + check it)
docker compose run --rm api uv run alembic upgrade head                    # apply migrations to the dev db
```
The `api` service mounts the Docker socket so Testcontainers can start sibling containers (reached via `host.docker.internal`); `.venv` lives in the `venv` volume.

Web (`web/`, Node 22):
```bash
npm install
npm run dev                             # http://localhost:5173, proxies /api -> :8000
npm test                                # vitest run
npx vitest run src/features/auth/LoginGate.test.tsx -t "401"   # single test
npm run lint                            # oxlint
npm run typecheck                       # tsc -b
npm run build
```

CI (`.github/workflows/ci.yml`) runs the `api` job only on changes under `api/**` and the `web` job only on `web/**` (both on workflow changes). The api job runs uv directly on the runner (Testcontainers uses the runner's Docker) and sets `COOKIE_SECURE=false`; it also runs `alembic upgrade head && alembic check` against a Postgres service, since tests use `create_all` and would not catch a missing migration.

## Architecture

- **Single origin.** Every backend route lives under `/api`. Locally Vite proxies `/api` to `localhost:8000`; on Vercel the `web` project rewrites `/api/*` to the separate `api` project (`web/vercel.json`, the destination URL is still a placeholder). There is no CORS setup by design. Cookies are same-origin session cookies (Starlette `SessionMiddleware`, `https_only` from `COOKIE_SECURE`).
- **App factory.** `api/app/main.py` exposes `create_app()` and a module-level `app` (Vercel entrypoint `app.main:app` in `pyproject.toml`). Tests build a fresh app with `create_app()` in `tests/conftest.py`. Routers are attached to an `APIRouter(prefix="/api")`.
- **Settings.** `app/settings.py` uses pydantic-settings reading `api/.env`; access through the cached `get_settings()`. With `COOKIE_SECURE=true` it refuses to start unless `SESSION_SECRET` has ≥ 32 chars and `FERNET_KEY` is a valid Fernet key.
- **Auth model (planned).** Google OAuth via Authlib, only `ALLOWED_EMAIL` may log in. All routes except `/api/health` and `/api/auth/*` require `require_user`. The Google refresh token is stored Fernet-encrypted in `GoogleCredential(id=1)`. The only Drive scope allowed is `drive.file`; never request broader Drive access.
- **Drive (planned).** Only the backend talks to Drive, through a `DriveClient` Protocol so tests inject a fake (`fake_drive` fixture). `DriveAuthError` maps to `401 {"detail": "google_reauth_required"}`, which the frontend turns into a "reconnect Google" button. CV uploads are validated (PDF, ≤ 4 MB) before any Drive call.
- **Test DB.** `tests/conftest.py` starts `postgres:16` via Testcontainers once per session and runs `create_all` (models must be imported before that); fixtures: `engine`, `session` (`TRUNCATE ... RESTART IDENTITY CASCADE` of all tables first), `client` (`get_session` overridden with that session). `app/db.py` holds the module-level `engine` and `get_session()`.
- **Frontend API access.** All requests go through `apiFetch` in `web/src/api/client.ts` (includes credentials, throws `ApiError{status, detail}`). Types are generated from the backend OpenAPI with the API running (`npm run gen:api` → `src/api/schema.d.ts`, run via `npx openapi-typescript@7` because it does not accept TypeScript 7 as a peer). Tests mock HTTP with MSW (`src/test/msw.ts`, unhandled requests fail) and render through `renderWithQuery` (`src/test/render.tsx`); `src/test/setup.ts` pins the language to `pl` before and after each test, so tests query Polish text. UI tokens live in `src/index.css`; the root `DESIGN.md` they came from is a local, git-ignored reference that may be absent, so treat `index.css` as the source of truth.

The plan's "Review Focus" section lists the edge cases that must have tests (duplicate offer URL → 409 with `existing_offer_id`, Google reauth, Polish characters and `/` in CV filenames, upload rejection before Drive, kanban rollback on failed drag).

## Conventions

- Ruff: line length 100, rules `E,F,I,UP,B`. Python indent 4, everything else 2, LF line endings (`.editorconfig`).
- Timestamps are stored as UTC-aware datetimes.
- Status values and order: `saved, applied, hr_interview, tech_interview, offer, rejected, withdrawn`; `work_mode` is `remote | hybrid | onsite`.
