# JobDeck

Prywatny tracker rekrutacji: firmy, oferty, statusy z historią (kanban + tabela) i CV na Google Drive przypięte do ofert.

- Specyfikacja: [`docs/superpowers/specs/2026-12-01-jobdeck-design.md`](docs/superpowers/specs/2026-12-01-jobdeck-design.md)
- Plan implementacji: [`docs/superpowers/plans/2026-12-01-jobdeck.md`](docs/superpowers/plans/2026-12-01-jobdeck.md)

## Struktura

```
api/    backend: FastAPI + SQLModel + PostgreSQL
web/    frontend: React + Vite + TypeScript
docs/   specyfikacja i plan
.github/workflows/ci.yml   testy przy każdym pushu i PR
```

## Wymagania

- Python 3.12 i [uv](https://docs.astral.sh/uv/)
- Node.js 22
- Docker (lokalny Postgres)

## Uruchomienie lokalne

```bash
# 1. Baza danych
cd api
docker compose up -d
cp .env.example .env

# 2. Backend  →  http://localhost:8000/docs
uv sync
uv run fastapi dev app/main.py

# 3. Frontend  →  http://localhost:5173  (w drugim terminalu)
cd web
npm install
npm run dev
```

Frontend przekierowuje `/api/*` na `localhost:8000`, więc w przeglądarce wszystko działa pod jednym adresem.

## Testy

```bash
cd api && uv run pytest
cd web && npm test
```

## Wdrożenie

Dwa projekty na Vercel podpięte do tego samego repozytorium: `api` (Root Directory `api`) i `web` (Root Directory `web`). Szczegóły w zadaniu 12 planu.
