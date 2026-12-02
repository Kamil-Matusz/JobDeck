# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

JobDeck is a private, single-user job-application tracker: companies, offers, status history (kanban + table), and CV PDFs stored on the owner's Google Drive and attached to offers. Monorepo with two independently deployed apps: `api/` (FastAPI) and `web/` (React + Vite).

The repo is at an early scaffold stage. The source of truth for what to build next is:
- Spec: `docs/superpowers/specs/2026-12-01-jobdeck-design.md` (data model, statuses, security rules)
- Plan: `docs/superpowers/plans/2026-12-01-jobdeck.md` (Tasks 0-12 with exact endpoint contracts, test names, and file layout). Execute it task-by-task, TDD-style, as its header instructs.

Docs, UI strings, and comments are in Polish; keep user-facing text in Polish.

Where the plan and the repo disagree, the repo wins: databases are named `jobdeck` / `jobdeck_test` (not `tracker`), and the frontend uses React 19, TypeScript 7, Vite 8, oxlint.

## Commands

Local Postgres (port **5433**, also creates `jobdeck_test` via `api/docker/init-test-db.sql`):
```bash
cd api && docker compose up -d && cp .env.example .env
```

API (`api/`, Python 3.12, uv):
```bash
uv sync
uv run fastapi dev app/main.py          # http://localhost:8000/api/docs
uv run pytest                           # all tests
uv run pytest tests/test_health.py::test_health -v   # single test
uv run ruff check . && uv run ruff format --check .  # lint (CI runs both)
```

Web (`web/`, Node 22):
```bash
npm install
npm run dev                             # http://localhost:5173, proxies /api -> :8000
npm test                                # vitest run
npx vitest run src/App.test.tsx -t "unavailable"   # single test
npm run lint                            # oxlint
npm run typecheck                       # tsc -b
npm run build
```

CI (`.github/workflows/ci.yml`) runs the `api` job only on changes under `api/**` and the `web` job only on `web/**` (both on workflow changes). The api job sets `TEST_DATABASE_URL` and `COOKIE_SECURE=false`.

## Architecture

- **Single origin.** Every backend route lives under `/api`. Locally Vite proxies `/api` to `localhost:8000`; on Vercel the `web` project rewrites `/api/*` to the separate `api` project (`web/vercel.json`, the destination URL is still a placeholder). There is no CORS setup by design. Cookies are same-origin session cookies (Starlette `SessionMiddleware`, `https_only` from `COOKIE_SECURE`).
- **App factory.** `api/app/main.py` exposes `create_app()` and a module-level `app` (Vercel entrypoint `app.main:app` in `pyproject.toml`). Tests build a fresh app with `create_app()` in `tests/conftest.py`. Routers are attached to an `APIRouter(prefix="/api")`.
- **Settings.** `app/settings.py` uses pydantic-settings reading `api/.env`; access through the cached `get_settings()`.
- **Auth model (planned).** Google OAuth via Authlib, only `ALLOWED_EMAIL` may log in. All routes except `/api/health` and `/api/auth/*` require `require_user`. The Google refresh token is stored Fernet-encrypted in `GoogleCredential(id=1)`. The only Drive scope allowed is `drive.file`; never request broader Drive access.
- **Drive (planned).** Only the backend talks to Drive, through a `DriveClient` Protocol so tests inject a fake (`fake_drive` fixture). `DriveAuthError` maps to `401 {"detail": "google_reauth_required"}`, which the frontend turns into a "reconnect Google" button. CV uploads are validated (PDF, ≤ 4 MB) before any Drive call.
- **Test DB (planned).** Tests run against real Postgres via `TEST_DATABASE_URL`: `create_all` once per session, `TRUNCATE ... RESTART IDENTITY CASCADE` before each test, `get_session` overridden.
- **Frontend API access.** All requests go through `apiFetch` in `web/src/api/client.ts` (includes credentials, throws `ApiError{status, detail}`). Types are planned to be generated from the backend OpenAPI (`npm run gen:api` → `src/api/schema.d.ts`).

The plan's "Review Focus" section lists the edge cases that must have tests (duplicate offer URL → 409 with `existing_offer_id`, Google reauth, Polish characters and `/` in CV filenames, upload rejection before Drive, kanban rollback on failed drag).

## Conventions

- Ruff: line length 100, rules `E,F,I,UP,B`. Python indent 4, everything else 2, LF line endings (`.editorconfig`).
- Timestamps are stored as UTC-aware datetimes.
- Status values and order: `saved, applied, hr_interview, tech_interview, offer, rejected, withdrawn`; `work_mode` is `remote | hybrid | onsite`.
