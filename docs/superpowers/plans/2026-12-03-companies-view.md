# Widok „Firmy” - plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Cel:** Zakładka „Firmy” z listą firm, linkami do stron kariery i datą ostatniego sprawdzenia, sortowana od najdawniej sprawdzanych.

**Architektura:** Backend dostaje pole `Company.last_checked_at` i endpoint `POST /api/companies/{id}/checked`. Frontend dodaje trzeci widok w przełączniku `App.tsx`, renderujący `CompaniesView` (formularz + tabela); sortowanie i formatowanie czasu w czystych funkcjach w `web/src/lib/companies.ts`.

**Tech stack:** FastAPI + SQLModel + Alembic (Docker), React 19 + TanStack Query + react-i18next + MSW/vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-companies-view-design.md`

## Global Constraints

- Python uruchamiany wyłącznie przez `docker compose run --rm api ...` w `api/`.
- Daty UTC-aware: `DateTime(timezone=True)`, wartość z `app.models.utcnow()`.
- Żadnego tekstu w komponentach na sztywno: klucze w `web/src/i18n/pl.ts`, tłumaczenia w `en.ts`.
- Testy frontu odpytują polski tekst (setup przypina `pl`).
- Ruff (linia 100) i oxlint + `tsc -b` muszą przechodzić.
- Szybkie dodawanie firmy w `OfferForm` zostaje z samą nazwą.
- Commity: tylko po zgodzie użytkownika (preferencja z globalnego CLAUDE.md), komunikaty w stylu `feat(api): ...` / `feat(web): ...`.

## Review Focus

1. Puste pole „Strona kariery” musi wysłać `careers_url: null`, nie `""` (backend zwróciłby 422) - test w Task 3.
2. Wyczyszczenie linku przy edycji wysyła `careers_url: null` i link znika - test w Task 3.
3. Polskie znaki w nazwach przy remisie sortowania („Ćma” przed „Delta”, bez rozróżniania wielkości liter) - test w Task 2.
4. Nieudane „Sprawdzone” (500) pokazuje toast i nie zmienia kolejności - test w Task 3.
5. `last_checked_at` minimalnie w przyszłości (zegar serwera do przodu) pokazuje „dzisiaj”, nie „jutro” - test w Task 2.

---

### Task 1: Backend - `last_checked_at` i endpoint „sprawdzone”

**Files:**
- Modify: `api/app/models.py` (`Company`), `api/app/schemas.py` (`CompanyRead`), `api/app/companies.py`
- Create: `api/migrations/versions/<rev>_company_last_checked_at.py` (autogenerate)
- Test: `api/tests/test_companies.py`

**Interfaces:**
- Produces: `CompanyRead.last_checked_at: datetime | None`; `POST /api/companies/{company_id}/checked` → 200 `CompanyRead`, 404 `{"detail": "company_not_found"}`.

- [ ] **Step 1: Testy** (dopisz do `test_companies.py`):

```python
def test_new_company_never_checked(auth_client):
    body = auth_client.post("/api/companies", json={"name": "ACME"}).json()
    assert body["last_checked_at"] is None


def test_mark_checked_sets_timestamp(auth_client):
    cid = auth_client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    before = datetime.now(UTC)
    r = auth_client.post(f"/api/companies/{cid}/checked")
    assert r.status_code == 200
    checked = datetime.fromisoformat(r.json()["last_checked_at"])
    assert checked.tzinfo is not None
    assert before <= checked <= datetime.now(UTC)
    listed = auth_client.get("/api/companies").json()[0]
    assert listed["last_checked_at"] == r.json()["last_checked_at"]


def test_mark_checked_404(auth_client):
    r = auth_client.post("/api/companies/999/checked")
    assert r.status_code == 404
    assert r.json()["detail"] == "company_not_found"
```

- [ ] **Step 2:** `docker compose run --rm api uv run pytest tests/test_companies.py -v` → 3 nowe testy FAIL.
- [ ] **Step 3:** `Company.last_checked_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))`; `CompanyRead.last_checked_at: datetime | None`; w `companies.py` `@router.post("/{company_id}/checked") def mark_checked(company_id: int, session: SessionDep) -> CompanyRead` - `_get_or_404`, ustaw `utcnow()`, commit, refresh, `_read`.
- [ ] **Step 4:** Migracja: `docker compose up -d db` (jeśli nie działa), `docker compose run --rm api uv run alembic upgrade head`, potem `docker compose run --rm api uv run alembic revision --autogenerate -m "company last_checked_at"`. Sprawdź, że zawiera tylko `add_column`/`drop_column` dla `company.last_checked_at` (`sa.DateTime(timezone=True)`, nullable). `docker compose run --rm api uv run alembic upgrade head` → bez błędów.
- [ ] **Step 5:** `docker compose run --rm api uv run pytest` → całość PASS; `docker compose run --rm api sh -c "uv run ruff format . && uv run ruff check . && uv run ruff format --check ."` → czysto.
- [ ] **Step 6: Commit** (po zgodzie): `feat(api): company last_checked_at and mark-checked endpoint`.

### Task 2: Front - typy, hooki, logika listy

**Files:**
- Modify: `web/src/api/schema.d.ts` (regenerowany), `web/src/api/hooks.ts`, `web/src/features/offers/OfferForm.test.tsx`, `web/src/features/cv/CvPicker.test.tsx`
- Create: `web/src/lib/companies.ts`, `web/src/lib/companies.test.ts`, `web/src/test/companies.ts`

**Interfaces:**
- Consumes: Task 1 (`last_checked_at`, `POST /api/companies/{id}/checked`).
- Produces:
  - `export type CompanyUpdate = components['schemas']['CompanyUpdate']`
  - `useUpdateCompany()` → mutacja `({ id, data }: { id: number; data: CompanyUpdate }) => CompanyRead` (`PATCH /api/companies/{id}`)
  - `useDeleteCompany()` → mutacja `(id: number) => void` (`DELETE`)
  - `useMarkCompanyChecked()` → mutacja `(id: number) => CompanyRead` (`POST .../checked`)
  - wszystkie trzy w `onSuccess` invalidują `['companies']`
  - `sortCompanies(companies: CompanyRead[]): CompanyRead[]` (nowa tablica)
  - `daysSince(iso: string, now: Date): number`
  - `formatCheckedAgo(iso: string, now: Date, language: string): string`
  - fixture `company(overrides: Partial<CompanyRead>): CompanyRead` w `src/test/companies.ts` (wzór: `src/test/offers.ts`; domyślnie `id: 1, name: 'Acme', careers_url: null, notes: '', created_at: '2026-11-01T10:00:00Z', last_checked_at: null, offers_count: 0`)

- [ ] **Step 1:** Z działającym API (`docker compose up -d` w `api/`) `npm run gen:api`; sprawdź, że `CompanyRead` w `schema.d.ts` ma `last_checked_at`.
- [ ] **Step 2:** Dodaj fixture `company()`, przepisz literały firm w `OfferForm.test.tsx` i `CvPicker.test.tsx` na `company({...})`. `npm run typecheck` → czysto.
- [ ] **Step 3: Testy** `web/src/lib/companies.test.ts`:

```ts
const NOW = new Date('2026-12-03T12:00:00Z')

it('puts never-checked first, then oldest checked, ties by name (Polish collation)', () => {
  const list = [
    company({ id: 1, name: 'Zeta', last_checked_at: '2026-12-02T10:00:00Z' }),
    company({ id: 2, name: 'delta', last_checked_at: null }),
    company({ id: 3, name: 'Ćma', last_checked_at: null }),
    company({ id: 4, name: 'Beta', last_checked_at: '2026-11-20T10:00:00Z' }),
  ]
  expect(sortCompanies(list).map((c) => c.name)).toEqual(['Ćma', 'delta', 'Beta', 'Zeta'])
})

it('formats relative days in Polish and English', () => {
  expect(formatCheckedAgo('2026-12-03T08:00:00Z', NOW, 'pl')).toBe('dzisiaj')
  expect(formatCheckedAgo('2026-12-02T08:00:00Z', NOW, 'pl')).toBe('wczoraj')
  expect(formatCheckedAgo('2026-11-21T12:00:00Z', NOW, 'pl')).toBe('12 dni temu')
  expect(formatCheckedAgo('2026-11-30T12:00:00Z', NOW, 'en')).toBe('3 days ago')
})

it('treats a timestamp slightly in the future as today', () => {
  expect(formatCheckedAgo('2026-12-03T12:00:05Z', NOW, 'pl')).toBe('dzisiaj')
})
```

- [ ] **Step 4:** `npx vitest run src/lib/companies.test.ts` → FAIL (brak modułu).
- [ ] **Step 5:** Implementacja w `lib/companies.ts`: `daysSince` = `Math.max(0, Math.floor((now - then) / 86_400_000))`; `formatCheckedAgo` = `new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(-daysSince(...), 'day')`; `sortCompanies` - `null` przed datami, daty rosnąco, remis `a.name.localeCompare(b.name, 'pl', { sensitivity: 'base' })`. Hooki w `hooks.ts` na wzór `useCreateCompany`.
- [ ] **Step 6:** `npm test && npm run lint && npm run typecheck` → PASS.
- [ ] **Step 7: Commit** (po zgodzie): `feat(web): company hooks and list ordering`.

### Task 3: Front - `CompaniesView`, formularz, zakładka

**Files:**
- Modify: `web/src/features/companies/CompanyForm.tsx`, `web/src/features/offers/OfferForm.tsx` (`onCreated` → `onSaved`), `web/src/App.tsx`, `web/src/i18n/pl.ts`, `web/src/i18n/en.ts`
- Create: `web/src/features/companies/CompaniesView.tsx`, `web/src/features/companies/CompaniesView.test.tsx`
- Test: `web/src/App.test.tsx` (zakładka)

**Interfaces:**
- Consumes: Task 2 (hooki, `sortCompanies`, `formatCheckedAgo`, fixture `company`).
- Produces:
  - `CompanyForm({ company, withDetails, onSaved }: { company?: CompanyRead; withDetails?: boolean; onSaved: (c: CompanyRead) => void })` - bez `company`: tworzenie (`POST`); z `company`: edycja (`PATCH`) z wypełnionymi polami i zawsze z detalami. `withDetails` pokazuje pola „Strona kariery” (`type="url"`) i „Notatki”. Pusty link (po `trim`) → `careers_url: null`. 409 → `company.duplicate`, inny błąd → `company.saveFailed`.
  - `CompaniesView()` - bez propsów.
  - `type View = 'board' | 'table' | 'companies'` w `App.tsx`.

Teksty (PL / EN), klucze nowe chyba że zaznaczono:

| klucz | pl | en |
|---|---|---|
| `shell.companies` | Firmy | Companies |
| `company.careersUrl` | Strona kariery | Careers page |
| `company.notes` | Notatki | Notes |
| `company.save` | Zapisz | Save |
| `company.saveFailed` | Nie udało się zapisać firmy | Could not save the company |
| `companies.title` | Firmy | Companies |
| `companies.empty` | Nie masz jeszcze żadnych firm | No companies yet |
| `companies.loadFailed` | Nie udało się wczytać firm | Could not load companies |
| `companies.colName` | Firma | Company |
| `companies.colCareers` | Strona kariery | Careers page |
| `companies.colChecked` | Ostatnio sprawdzone | Last checked |
| `companies.colOffers` | Oferty | Offers |
| `companies.colNotes` | Notatki | Notes |
| `companies.never` | nigdy | never |
| `companies.markChecked` | Sprawdzone | Checked |
| `companies.checkFailed` | Nie udało się oznaczyć firmy | Could not mark the company |
| `companies.edit` | Edytuj | Edit |
| `companies.editTitle` | Edytuj firmę | Edit company |
| `companies.delete` | Usuń | Delete |
| `companies.deleteBlocked` | Nie można usunąć firmy, która ma oferty | A company with offers cannot be deleted |
| `companies.deleteFailed` | Nie udało się usunąć firmy | Could not delete the company |

- [ ] **Step 1: Testy** `CompaniesView.test.tsx` (MSW, `renderWithQuery`, handlery stanowe na tablicy firm w teście):
  - `renders companies never-checked first with careers links` - 2 firmy (`Acme` sprawdzona `2026-11-20`, `Globex` `null`, `careers_url: 'https://globex.pl/kariera'`); wiersze w kolejności `Globex`, `Acme`; nagłówki `['Firma','Strona kariery','Ostatnio sprawdzone','Oferty','Notatki','']`; link `globex.pl/kariera` ma `href='https://globex.pl/kariera'`, `target='_blank'`; komórka `Globex` w kolumnie sprawdzenia = `nigdy`; `Acme` bez linku → `-`.
  - `marks a company checked and moves it down` - `POST /api/companies/2/checked` ustawia `last_checked_at` na teraz; po kliknięciu „Sprawdzone” w wierszu `Globex` kolejność `Acme`, `Globex`, a komórka = `dzisiaj`.
  - `keeps order and shows a toast when marking fails` - handler 500; po kliknięciu widać `Nie udało się oznaczyć firmy`, kolejność bez zmian.
  - `adds a company with careers url and notes` - wpisz nazwę, link `https://beta.pl/praca`, notatki; body `POST` = `{ name: 'Beta', careers_url: 'https://beta.pl/praca', notes: 'x' }`.
  - `sends null careers_url when the field is empty` - body `POST` ma `careers_url: null`.
  - `edits a company and can clear its careers url` - „Edytuj” otwiera dialog z wypełnionymi polami; wyczyść link, „Zapisz”; body `PATCH /api/companies/2` ma `careers_url: null`; dialog się zamyka.
  - `disables delete for a company with offers` - `offers_count: 3` → przycisk „Usuń” w tym wierszu `toBeDisabled()`, ma `title` = `Nie można usunąć firmy, która ma oferty`; dla firmy z `0` kliknięcie wysyła `DELETE` i wiersz znika.
  - `shows duplicate-name error` - `POST` → 409 → `Firma o tej nazwie już istnieje`.
  - W `App.test.tsx`: kliknięcie przycisku „Firmy” w grupie „Widok” pokazuje nagłówek tabeli `Ostatnio sprawdzone` i `aria-pressed=true` na „Firmy”.
- [ ] **Step 2:** `npx vitest run src/features/companies src/App.test.tsx` → FAIL.
- [ ] **Step 3:** Rozszerz `CompanyForm` (interfejs wyżej; w `OfferForm` zmień tylko nazwę propa na `onSaved`). Zbuduj `CompaniesView`: karta jak w widoku tabeli (`rounded-2xl border border-hairline bg-card p-6 sm:p-8`), `CompanyForm withDetails` u góry, pod nim `Table` z `sortCompanies(data)`; link wyświetla URL bez `https://`/`http://`, `rel="noopener noreferrer"`; „Ostatnio sprawdzone” = `formatCheckedAgo(iso, new Date(), i18n.language)` albo `t('companies.never')`; akcje: `Button size="sm" variant="outline"` (Sprawdzone, Edytuj, Usuń). Błędy „Sprawdzone” i „Usuń” → `toast.error(...)` (sonner, jak w `useMoveOffer`). Edycja w `Dialog` z `CompanyForm company={c}`, zamknięcie w `onSaved`. Usuwanie bez potwierdzenia (decyzja: nic nie traci, bo firmy z ofertami nie da się usunąć). Dodaj trzeci przycisk w `App.tsx`.
- [ ] **Step 4:** `npm test && npm run lint && npm run typecheck && npm run build` → PASS.
- [ ] **Step 5:** Sprawdzenie ręczne: `npm run dev` z działającym API - dodaj firmę z linkiem, kliknij „Sprawdzone”, przełącz język na EN.
- [ ] **Step 6: Commit** (po zgodzie): `feat(web): companies view with careers links and last-checked`.
