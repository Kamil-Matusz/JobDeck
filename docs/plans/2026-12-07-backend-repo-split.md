# Wydzielenie backendu do osobnego repozytorium - plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Cel:** przenieść `api/` z historią commitów do nowego repozytorium `Kamil-Matusz/jobdeck-api`, przepiąć na nie projekt `api` na Vercel i dopiero wtedy usunąć `api/` z `Kamil-Matusz/JobDeck`.

**Architektura:** `git subtree split --prefix=api` tworzy gałąź, w której zawartość `api/` leży w korzeniu, a historia obejmuje tylko commity dotykające `api/`. Ta gałąź staje się `main` nowego repo. Pliki z korzenia monorepo, od których zależy backend (`.editorconfig`, `.gitattributes`, `.gitignore`, CI, instrukcje dla agentów), dochodzą osobnym commitem. `JobDeck` zostaje repozytorium frontendu i dokumentacji (`docs/` nie jest przenoszone).

**Stack:** git 2.54 (`git subtree` wbudowany; `git filter-repo` i `gh` nie są zainstalowane), Docker, GitHub Actions, Vercel.

**Spec:** brak osobnego dokumentu. Decyzja zapadła w rozmowie 2026-12-07; ten plan jest jedynym źródłem.

## Global Constraints

- Nazwa nowego repo: `Kamil-Matusz/jobdeck-api`, **prywatne**, tworzone puste (bez README, licencji, `.gitignore`), domyślna gałąź `main`.
- Lokalny klon nowego repo: `D:\IT\Projects\jobdeck-api` (obok `D:\IT\Projects\JobDeck`).
- Kod backendu nie zmienia się w żadnym zadaniu. Tree `main` nowego repo po zadaniu 1 musi być identyczne z `main:api` w monorepo.
- Python działa tylko w Dockerze (`docker compose run --rm api ...`), nie ma lokalnego Pythona ani uv.
- Końce linii LF, wcięcia 2 (Python 4), jak w obecnym `.editorconfig`.
- Dokumentacja po polsku, komentarze w kodzie i konfiguracji po angielsku.
- Kolejność jest wiążąca: `api/` znika z monorepo dopiero po tym, jak produkcyjny Vercel buduje się z nowego repo (zadanie 4 po zadaniu 3).
- Operacje na kontach (utworzenie repo na GitHubie, zmiana repo w ustawieniach projektu Vercel) wykonuje właściciel ręcznie; agent podaje dokładne wartości i czeka na potwierdzenie.
- Commity tylko po zgodzie właściciela (globalna preferencja „Ask before committing to git”).

## Review Focus

1. **Vercel nadal ma Root Directory `api`** po przepięciu repo → build pada, bo w nowym repo nie ma katalogu `api/`. Oczekiwane: Root Directory pusty (`./`). Sprawdzenie w zadaniu 3, krok 3.
2. **CI w nowym repo z `working-directory: api`** skopiowanym ze starego workflow → każdy krok pada na „No such file or directory”. Oczekiwane: workflow bez `working-directory` i bez joba `changes`. Sprawdzenie w zadaniu 2, krok 6.
3. **Utrata historii lub zawartości przy splicie** (np. pominięty plik albo merge commit, który wciągnął coś spoza `api/`). Oczekiwane: hash tree identyczny z `main:api`. Sprawdzenie w zadaniu 1, krok 2.
4. **Lokalna baza deweloperska „znika”** po uruchomieniu compose z nowego katalogu. Wolumen nazywa się `jobdeck_pgdata` od `name: jobdeck` w `docker-compose.yml`, więc dane przetrwają, o ile `name:` się nie zmieni. Sprawdzenie w zadaniu 2, krok 4.
5. **Frontend traci API po usunięciu `api/`** (lokalnie proxy Vite na `:8000`, `npm run gen:api` z `localhost:8000`). Oczekiwane: oba działają z backendem uruchomionym z `D:\IT\Projects\jobdeck-api`. Sprawdzenie w zadaniu 4, krok 5.

---

### Task 1: Gałąź z historią backendu i nowe repo na GitHubie

**Pliki:** brak zmian w plikach. Powstaje gałąź `api-split` w `JobDeck` i repo `jobdeck-api`.

**Interfaces:**
- Produces: zdalne `git@github.com:Kamil-Matusz/jobdeck-api.git`, gałąź `main` z historią `api/`; lokalny klon w `D:\IT\Projects\jobdeck-api`.

- [ ] **Krok 1: Wydziel historię `api/`** (w `D:\IT\Projects\JobDeck`, na aktualnym `main`, czysty working tree poza `.claude/`)

Run: `git checkout main && git pull && git subtree split --prefix=api -b api-split`
Expected: na końcu wypisany hash commita, gałąź `api-split` istnieje.

- [ ] **Krok 2: Sprawdź, że zawartość jest identyczna**

Run: `test "$(git rev-parse 'api-split^{tree}')" = "$(git rev-parse 'main:api')" && echo OK`
Expected: `OK`. Dodatkowo `git log --oneline api-split | wc -l` zwraca liczbę zbliżoną do `git log --oneline -- api | wc -l` (dziś 14).

- [ ] **Krok 3: Właściciel tworzy puste prywatne repo** `Kamil-Matusz/jobdeck-api` na GitHubie (bez README, licencji i `.gitignore`). Agent czeka na potwierdzenie.

- [ ] **Krok 4: Wypchnij gałąź jako `main` nowego repo**

Run: `git push git@github.com:Kamil-Matusz/jobdeck-api.git api-split:main`
Expected: `* [new branch] api-split -> main`.

- [ ] **Krok 5: Sklonuj nowe repo i usuń gałąź pomocniczą**

Run: `git clone git@github.com:Kamil-Matusz/jobdeck-api.git /d/IT/Projects/jobdeck-api && git branch -D api-split`
Expected: w `D:\IT\Projects\jobdeck-api` są w korzeniu `app/`, `tests/`, `migrations/`, `pyproject.toml`, `docker-compose.yml`.

---

### Task 2: Pliki korzenia i CI w `jobdeck-api`

**Pliki (wszystkie w `D:\IT\Projects\jobdeck-api`):**
- Create: `.editorconfig`, `.gitattributes` - kopie 1:1 z korzenia `JobDeck`.
- Create: `.gitignore` - sekcje „Python”, „Env / sekrety”, „Vercel”, „Skille agentów” i „IDE / system” z obecnego `JobDeck/.gitignore`; bez sekcji „Node” i „Lokalne materiały referencyjne do designu”.
- Create: `.github/workflows/ci.yml` - treść poniżej.
- Create: `CLAUDE.md`, `AGENTS.md` (ten drugi z jedną linią `@CLAUDE.md`, jak w monorepo).
- Modify: `README.md` - zastępuje obecny jednozdaniowy README.

**Interfaces:**
- Consumes: klon z zadania 1.
- Produces: zielone CI na `main` nowego repo.

- [ ] **Krok 1: Skopiuj `.editorconfig`, `.gitattributes`, przytnij `.gitignore`** zgodnie z listą wyżej.

- [ ] **Krok 2: Utwórz `.github/workflows/ci.yml`**

To job `api` ze starego workflow bez `working-directory` i bez filtrowania ścieżek:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  api:
    runs-on: ubuntu-latest
    env:
      COOKIE_SECURE: "false"
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v6
        with:
          enable-cache: true
      - run: uv sync --locked
      - run: uv run ruff check .
      - run: uv run ruff format --check .
      - run: uv run pytest
```

- [ ] **Krok 3: Napisz `README.md` i `CLAUDE.md`**

`README.md`: opis z pierwszej linii obecnego `JobDeck/README.md`, wymaganie Docker, sekcje „Uruchomienie lokalne” i „Testy” tylko w części backendu (bez `cd api`), wdrożenie „projekt `api` na Vercel, Root Directory pusty”, link do frontendu `https://github.com/Kamil-Matusz/JobDeck` i do specyfikacji `https://github.com/Kamil-Matusz/JobDeck/blob/main/docs/specs/2026-12-01-jobdeck-design.md`.

`CLAUDE.md`: z obecnego `JobDeck/CLAUDE.md` przenieś sekcję „Commands → API” (bez `cd api`), z „Architecture” punkty Single origin, App factory, Settings, Auth model, Drive, Test DB, a z „Conventions” całość. Dopisz jedno zdanie, że spec i plany leżą w repo `JobDeck` w `docs/specs/` i `docs/plans/` (link jak wyżej), a frontend generuje typy z `/api/openapi.json`, więc zmiana kontraktu wymaga PR także w `JobDeck`. Pomiń wszystko o `web/`, Node, i18n i MSW.

- [ ] **Krok 4: Uruchom backend z nowego katalogu**

Run: najpierw `docker compose down` w `JobDeck/api` (bez `-v`), bo oba katalogi to ten sam projekt compose `jobdeck` z tymi samymi kontenerami. Potem w `jobdeck-api`: skopiuj istniejący `JobDeck/api/.env` (jest poza gitem) do `.env`, `docker compose up -d`, `curl -s http://localhost:8000/api/health`.
Expected: odpowiedź health OK, a dane w lokalnej bazie są te same co wcześniej (`docker volume ls` pokazuje ten sam `jobdeck_pgdata`).

- [ ] **Krok 5: Testy i lint w kontenerze**

Run: `docker compose run --rm api uv run pytest` oraz `docker compose run --rm api sh -c "uv run ruff check . && uv run ruff format --check ."`
Expected: wszystkie testy PASS, ruff bez uwag.

- [ ] **Krok 6: Commit i push** (po zgodzie właściciela)

```bash
git add .editorconfig .gitattributes .gitignore .github/workflows/ci.yml CLAUDE.md AGENTS.md README.md
git commit -m "chore: pliki repozytorium i CI po wydzieleniu z monorepo"
git push
```

Expected: workflow CI na `main` w `jobdeck-api` przechodzi (zakładka Actions na GitHubie).

---

### Task 3: Przepięcie projektu `api` na Vercel

**Pliki:** brak. Zmiana w ustawieniach Vercel, wykonuje ją właściciel.

**Interfaces:**
- Consumes: `main` nowego repo z zielonym CI (zadanie 2).
- Produces: produkcyjne API budowane z `jobdeck-api`, pod tą samą domeną co dotąd (rewrite w `JobDeck/web/vercel.json` bez zmian).

- [ ] **Krok 1: Właściciel w projekcie `api` na Vercel:** Settings → Git → Disconnect `Kamil-Matusz/JobDeck`, Connect `Kamil-Matusz/jobdeck-api`.

- [ ] **Krok 2: Właściciel:** Settings → Build and Deployment → Root Directory ustaw na pusty (`./`). Zmienne środowiskowe zostają w projekcie, niczego nie przenosi.

- [ ] **Krok 3: Właściciel uruchamia Redeploy produkcji** i potwierdza, że build przeszedł.

- [ ] **Krok 4: Sprawdź API przez domenę frontendu**

Run: `curl -s https://<domena-web>/api/health` (domenę podaje właściciel).
Expected: ta sama odpowiedź health co lokalnie. Właściciel loguje się w aplikacji i otwiera listę ofert, by potwierdzić, że sesja i baza działają.

---

### Task 4: Usunięcie backendu z `JobDeck`

**Pliki (w `D:\IT\Projects\JobDeck`, na gałęzi `chore/remove-api`):**
- Delete: `api/` w całości.
- Modify: `.github/workflows/ci.yml` - usuń joby `changes` i `api`; job `web` traci `needs` i `if`.
- Modify: `.gitignore` - usuń sekcję „Python”.
- Modify: `README.md` - sekcja „Struktura” bez `api/`; „Wymagania”, „Uruchomienie lokalne” i „Testy”: backend uruchamia się z repo `jobdeck-api` (link), frontend jak dotąd; „Wdrożenie”: projekt `web` z tego repo, `api` z `jobdeck-api`.
- Modify: `CLAUDE.md` - sekcja „Project” mówi, że to repo frontendu i dokumentacji, a backend jest w `Kamil-Matusz/jobdeck-api` (klon obok, w `../jobdeck-api`); usuń „Commands → API”, zdanie o Pythonie w Dockerze z „Where the plan and the repo disagree” i opis joba `api` z akapitu CI; punkty architektury backendu skróć do jednego zdania z odesłaniem do `CLAUDE.md` w `jobdeck-api`. Single origin i Frontend API access zostają bez zmian.

**Interfaces:**
- Consumes: produkcja budowana z `jobdeck-api` (zadanie 3, krok 4 potwierdzony).
- Produces: PR w `Kamil-Matusz/JobDeck` z usuniętym `api/`.

- [ ] **Krok 1: Usuń katalog**

Nie uruchamiaj tu `docker compose down`: projekt compose `jobdeck` działa już z `jobdeck-api` (zadanie 2, krok 4) i zostałby zatrzymany.

Run: `git checkout -b chore/remove-api && git rm -r api`
Expected: `git status` pokazuje usunięte pliki `api/`. Na dysku zostaje nieśledzony `api/.env`; usuń go ręcznie po upewnieniu się, że `jobdeck-api/.env` ma tę samą treść.

- [ ] **Krok 2: Zmień `ci.yml`, `.gitignore`, `README.md`, `CLAUDE.md`** zgodnie z listą plików.

- [ ] **Krok 3: Sprawdź, że nic nie odwołuje się do `api/`**

Run: `git grep -n -E '(^|[^/])api/' -- ':!docs' ':!web/src'`
Expected: brak trafień poza celowymi linkami do `jobdeck-api`. `docs/` zostaje bez zmian: historyczne plany opisują stan monorepo.

- [ ] **Krok 4: Testy frontendu**

Run (w `web/`): `npm run lint && npm run typecheck && npm test && npm run build`
Expected: wszystko PASS.

- [ ] **Krok 5: Frontend z backendem z nowego repo**

Run: backend `docker compose up -d` w `D:\IT\Projects\jobdeck-api`, potem w `web/` `npm run gen:api` i `npm run dev`.
Expected: `git diff web/src/api/schema.d.ts` jest pusty, a aplikacja na `http://localhost:5173` loguje się i pokazuje oferty.

- [ ] **Krok 6: Commit, push i PR** (po zgodzie właściciela)

```bash
git add -A .github/workflows/ci.yml .gitignore README.md CLAUDE.md
git commit -m "chore: backend przeniesiony do repozytorium jobdeck-api"
git push -u origin chore/remove-api
```

Expected: PR do `main` w `Kamil-Matusz/JobDeck`, job `web` w CI zielony. PR otwiera właściciel przez stronę GitHuba (brak `gh` lokalnie).

## Poza zakresem

- Zmiana nazwy `JobDeck` na np. `jobdeck-web`.
- Commitowanie `openapi.json` w `jobdeck-api`, żeby `gen:api` nie wymagało działającego backendu. Warto zrobić później jako osobną zmianę.
- Przenoszenie `docs/` albo `skills-lock.json` do nowego repo.
