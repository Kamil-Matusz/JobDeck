# Archiwizacja i usuwanie ofert - plan wdrożenia

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Cel:** Zakończone oferty można zarchiwizować (pojedynczo lub wszystkie naraz), żeby zniknęły z tablicy; każdą ofertę można usunąć z UI.

**Architektura:** Backend dostaje pole `Offer.archived_at`, trzy endpointy (`archive`, `unarchive`, `archive-finished`) i filtr `include_archived` w liście. Frontend: przycisk „Archiwizuj wszystkie” przy sekcji „Zakończone” w `Board`, przyciski Archiwizuj/Przywróć/Usuń w `OfferDrawer`, przełącznik „Pokaż zarchiwizowane” w `OffersTable`.

**Tech stack:** FastAPI + SQLModel + Alembic (Docker), React 19 + TanStack Query + react-i18next + MSW/vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-offer-archive-delete-design.md`

## Global Constraints

- Python uruchamiany wyłącznie przez `docker compose run --rm api ...` w `api/`.
- Daty UTC-aware: `DateTime(timezone=True)`, wartość z `app.models.utcnow()`.
- Zakończone statusy to dokładnie `rejected` i `withdrawn`.
- Żadnego tekstu w komponentach na sztywno: klucze w `web/src/i18n/pl.ts`, tłumaczenia w `en.ts`. Unikaj form liczby mnogiej zależnych od `count` (wzór: `'Zakończone ({{count}})'`).
- Testy frontu odpytują polski tekst (setup przypina `pl`); nieobsłużone żądania MSW failują test.
- Ruff (linia 100), oxlint i `tsc -b` muszą przechodzić.
- Commity: tylko po zgodzie użytkownika (globalny CLAUDE.md), styl `feat(api): ...` / `feat(web): ...`.

## Review Focus

1. Archiwizacja aktywnej oferty (np. `applied`) → 409 `offer_not_finished`, oferta bez zmian - test w Task 1.
2. Duplikat URL wskazujący zarchiwizowaną ofertę nadal daje 409 z `existing_offer_id`, a drawer tej oferty pokazuje „Zarchiwizowana” i „Przywróć” - testy w Task 1 i Task 3.
3. Anulowanie okna „Usuń” nie wysyła `DELETE` - test w Task 3.
4. Nieudane usunięcie (500) pokazuje toast, drawer zostaje otwarty - test w Task 3.
5. „Archiwizuj wszystkie” przy zerze zakończonych jest nieaktywny; nieudane (500) pokazuje toast i karty zostają - test w Task 2.

---

### Task 1: Backend - `archived_at`, endpointy i filtr listy

**Files:**
- Modify: `api/app/models.py` (`Offer`, stała `FINISHED_STATUSES`), `api/app/schemas.py` (`OfferRead`, nowy `ArchiveResult`), `api/app/offers.py`
- Create: `api/migrations/versions/<rev>_offer_archived_at.py` (autogenerate)
- Test: `api/tests/test_offers.py`, `api/tests/test_companies.py`

**Interfaces:**
- Produces:
  - `FINISHED_STATUSES: frozenset[OfferStatus] = frozenset({OfferStatus.rejected, OfferStatus.withdrawn})` w `app/models.py`.
  - `Offer.archived_at: datetime | None` (UTC); `OfferRead.archived_at: datetime | None` (więc też w `OfferDetail`).
  - `GET /api/offers?include_archived=false` (domyślnie `false` → pomija zarchiwizowane).
  - `POST /api/offers/{id}/archive` → 200 `OfferRead`; 404 `offer_not_found`; 409 `{"detail": "offer_not_finished"}`. Już zarchiwizowana: 200, `archived_at` bez zmian.
  - `POST /api/offers/{id}/unarchive` → 200 `OfferRead` z `archived_at: null`; 404.
  - `POST /api/offers/archive-finished` → 200 `ArchiveResult{archived: int}`.
  - `PATCH /api/offers/{id}/status` na status spoza `FINISHED_STATUSES` zeruje `archived_at`.

- [ ] **Step 1: Testy** (dopisz do `test_offers.py`, użyj istniejących `make_company`, `make_offer`, `set_status`; dodaj `from datetime import datetime`):

```python
def archive(auth_client, offer_id):
    return auth_client.post(f"/api/offers/{offer_id}/archive")


def test_archive_finished_offer(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "rejected")
    r = archive(auth_client, o["id"])
    assert r.status_code == 200
    assert datetime.fromisoformat(r.json()["archived_at"]).tzinfo is not None
    assert r.json()["status"] == "rejected"


def test_archive_active_offer_409(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "applied")
    r = archive(auth_client, o["id"])
    assert r.status_code == 409
    assert r.json()["detail"] == "offer_not_finished"
    assert auth_client.get(f"/api/offers/{o['id']}").json()["archived_at"] is None


def test_archive_twice_keeps_timestamp(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "withdrawn")
    first = archive(auth_client, o["id"]).json()["archived_at"]
    assert archive(auth_client, o["id"]).json()["archived_at"] == first


def test_archive_missing_404(auth_client):
    assert archive(auth_client, 999).status_code == 404


def test_list_hides_archived_by_default(auth_client):
    cid = make_company(auth_client)
    kept = make_offer(auth_client, cid, url="https://acme.pl/jobs/1")
    gone = make_offer(auth_client, cid, url="https://acme.pl/jobs/2")
    set_status(auth_client, gone["id"], "rejected")
    archive(auth_client, gone["id"])
    assert [o["id"] for o in auth_client.get("/api/offers").json()] == [kept["id"]]
    ids = {o["id"] for o in auth_client.get("/api/offers?include_archived=true").json()}
    assert ids == {kept["id"], gone["id"]}


def test_unarchive(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "rejected")
    archive(auth_client, o["id"])
    r = auth_client.post(f"/api/offers/{o['id']}/unarchive")
    assert r.status_code == 200
    assert r.json()["archived_at"] is None


def test_archive_finished_bulk(auth_client):
    cid = make_company(auth_client)
    rejected = make_offer(auth_client, cid, url="https://acme.pl/jobs/1")
    withdrawn = make_offer(auth_client, cid, url="https://acme.pl/jobs/2")
    active = make_offer(auth_client, cid, url="https://acme.pl/jobs/3")
    set_status(auth_client, rejected["id"], "rejected")
    set_status(auth_client, withdrawn["id"], "withdrawn")
    r = auth_client.post("/api/offers/archive-finished")
    assert r.status_code == 200
    assert r.json() == {"archived": 2}
    assert [o["id"] for o in auth_client.get("/api/offers").json()] == [active["id"]]
    assert auth_client.post("/api/offers/archive-finished").json() == {"archived": 0}


def test_active_status_unarchives(auth_client):
    o = make_offer(auth_client, make_company(auth_client))
    set_status(auth_client, o["id"], "rejected")
    archive(auth_client, o["id"])
    assert set_status(auth_client, o["id"], "withdrawn").json()["archived_at"] is not None
    assert set_status(auth_client, o["id"], "applied").json()["archived_at"] is None


def test_duplicate_url_points_to_archived(auth_client):
    cid = make_company(auth_client)
    o = make_offer(auth_client, cid)
    set_status(auth_client, o["id"], "rejected")
    archive(auth_client, o["id"])
    r = auth_client.post(
        "/api/offers", json={"company_id": cid, "title": "X", "url": "https://acme.pl/jobs/1"}
    )
    assert r.status_code == 409
    assert r.json()["existing_offer_id"] == o["id"]
```

W `test_companies.py`: `test_offers_count_includes_archived` - firma z jedną ofertą `rejected` zarchiwizowaną → `offers_count == 1`, `DELETE` firmy → 409.

- [ ] **Step 2: Uruchom - mają failować**

Run: `docker compose run --rm api uv run pytest tests/test_offers.py tests/test_companies.py -v`
Expected: nowe testy FAIL (brak `archived_at` / 404 / 405).

- [ ] **Step 3: Implementacja**
  - `Offer.archived_at` jak `Company.last_checked_at`; `FINISHED_STATUSES` pod `STATUS_ORDER`.
  - `OfferRead.archived_at: datetime | None`; `class ArchiveResult(BaseModel): archived: int`.
  - `list_offers(..., include_archived: bool = False)`: bez flagi `where(col(Offer.archived_at).is_(None))`.
  - `archive_offer`, `unarchive_offer`, `archive_finished` w `offers.py`. `archive-finished` zadeklaruj przed trasami z `{offer_id}` dla czytelności; ustawia jeden `utcnow()` wszystkim pasującym ofertom w jednym commicie.
  - `change_status`: `if data.status not in FINISHED_STATUSES: offer.archived_at = None`.

- [ ] **Step 4: Migracja**

Run: `docker compose run --rm api uv run alembic revision --autogenerate -m "offer archived_at"`, potem `uv run ruff format migrations && uv run ruff check migrations`, potem `uv run alembic upgrade head`.
Expected: migracja dodaje tylko kolumnę `offer.archived_at` (`DateTime(timezone=True)`, nullable).

- [ ] **Step 5: Testy i lint przechodzą**

Run: `docker compose run --rm api sh -c "uv run pytest && uv run ruff check . && uv run ruff format --check ."`
Expected: wszystko PASS, ruff bez uwag.

- [ ] **Step 6: Commit** (po zgodzie) - `feat(api): offer archiving`

---

### Task 2: Web - typy, hooki i „Archiwizuj wszystkie” na tablicy

**Files:**
- Modify: `web/src/api/schema.d.ts` (regeneracja), `web/src/api/hooks.ts`, `web/src/test/offers.ts`, `web/src/features/board/Board.tsx`, `web/src/i18n/pl.ts`, `web/src/i18n/en.ts`
- Test: `web/src/features/board/Board.test.tsx`

**Interfaces:**
- Consumes: endpointy z Task 1.
- Produces (w `hooks.ts`):
  - `OfferFilters = { status?: OfferStatus; includeArchived?: boolean }`; `useOffers` dodaje `include_archived=true` tylko gdy `includeArchived`.
  - `useArchiveFinished()` → mutacja `() => Promise<{ archived: number }>`, `onSuccess` unieważnia `['offers']`.
  - `offer()` w `test/offers.ts` ma domyślnie `archived_at: null`.

- [ ] **Step 1: Regeneracja typów** - z działającym API: `npm run gen:api`. Expected: `OfferRead` ma `archived_at`, jest `ArchiveResult`. Dopisz `archived_at: null` do fabryki `offer()`.

- [ ] **Step 2: Testy** (w `Board.test.tsx`, w stylu istniejących):
  - `archives all finished offers` - lista z jedną `rejected` i jedną `saved`; MSW `POST /api/offers/archive-finished` → `{archived: 1}` i podmienia `GET /api/offers` na samą `saved`. Klik „Archiwizuj wszystkie” → toast `Zarchiwizowane oferty: 1`, nagłówek `Zakończone (0)`.
  - `disables archive all when nothing is finished` - same aktywne oferty → przycisk `toBeDisabled()`.
  - `shows a toast when archive all fails` - 500 → toast `Nie udało się zarchiwizować ofert`, nagłówek nadal `Zakończone (1)`.
  - `archive all does not toggle the finished section` - po kliknięciu sekcja zostaje zwinięta (`details` bez `open`).

- [ ] **Step 3: Uruchom - failują**

Run: `npx vitest run src/features/board/Board.test.tsx`
Expected: nowe testy FAIL (brak przycisku).

- [ ] **Step 4: Implementacja** - przycisk `Button variant="outline" size="sm"` w nagłówku sekcji „Zakończone”, **poza** `<summary>` (np. `details` w kontenerze `relative`, przycisk pozycjonowany absolutnie w prawym górnym rogu). Wyłączony gdy `finishedCount === 0` lub mutacja w toku. Toast sukcesu `toast.success`, błędu `toast.error`.

Klucze:

| klucz | pl | en |
|---|---|---|
| `board.archiveAll` | Archiwizuj wszystkie | Archive all |
| `board.archivedCount` | Zarchiwizowane oferty: {{count}} | Archived offers: {{count}} |
| `board.archiveAllFailed` | Nie udało się zarchiwizować ofert | Could not archive the offers |

- [ ] **Step 5: Testy, lint, typy**

Run: `npm test && npm run lint && npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit** (po zgodzie) - `feat(web): archive all finished offers from the board`

---

### Task 3: Web - Archiwizuj / Przywróć / Usuń w szczegółach oferty

**Files:**
- Modify: `web/src/api/hooks.ts`, `web/src/features/offers/OfferDrawer.tsx`, `web/src/i18n/pl.ts`, `web/src/i18n/en.ts`
- Test: `web/src/features/offers/OfferDrawer.test.tsx`

**Interfaces:**
- Consumes: `OfferFilters`, fabryka `offer()` z Task 2.
- Produces (w `hooks.ts`):
  - `useArchiveOffer(id: number)`, `useUnarchiveOffer(id: number)` → mutacje `() => Promise<OfferRead>`, unieważniają `['offer', id]` i `['offers']`.
  - `useDeleteOffer(id: number)` → mutacja `() => Promise<void>` (`DELETE`); `onSuccess`: `removeQueries(['offer', id])`, unieważnia `['offers']` i `['companies']`.
- `OfferDetails` dostaje `onClose` z `OfferDrawer`.

- [ ] **Step 1: Testy** (w `OfferDrawer.test.tsx`, z `<Toaster />` jak w `CompaniesView.test.tsx` tam, gdzie sprawdzany jest toast):
  - `archives a finished offer` - `status: 'rejected'`; przycisk „Archiwizuj”; po kliknięciu (MSW `POST /api/offers/1/archive`, potem `GET` zwraca `archived_at` ustawione) widać odznakę „Zarchiwizowana” i przycisk „Przywróć”.
  - `hides archive for an active offer` - `status: 'hr_interview'` → brak przycisku „Archiwizuj”.
  - `restores an archived offer` - `archived_at` ustawione → klik „Przywróć” wysyła `POST /api/offers/1/unarchive`, odznaka znika.
  - `deletes after confirmation` - klik „Usuń” → dialog „Usunąć ofertę?”; klik „Usuń” w dialogu wysyła `DELETE /api/offers/1` i woła `onClose`.
  - `cancel keeps the offer` - „Usuń” → „Anuluj”; brak handlera `DELETE` w MSW (żądanie wywaliłoby test), `onClose` niewywołane.
  - `shows a toast when delete fails` - `DELETE` → 500; toast `Nie udało się usunąć oferty`, `onClose` niewywołane.
  - `shows a toast when archive fails` - 500 → toast `Nie udało się zarchiwizować oferty`.

- [ ] **Step 2: Uruchom - failują**

Run: `npx vitest run src/features/offers/OfferDrawer.test.tsx`
Expected: nowe testy FAIL.

- [ ] **Step 3: Implementacja**
  - Odznaka „Zarchiwizowana” (`Badge variant="secondary"`) obok odznaki statusu, gdy `archived_at`.
  - Rząd akcji na dole szczegółów (pod historią): „Archiwizuj” (tylko `rejected`/`withdrawn` bez `archived_at`) albo „Przywróć” (gdy `archived_at`), oraz „Usuń” (`variant="destructive"`).
  - Potwierdzenie usunięcia w `Dialog` z `@/components/ui/dialog` (tytuł, opis, „Anuluj”, „Usuń”). Po sukcesie zamknij dialog i wywołaj `onClose`.

Klucze (sekcja `offer`):

| klucz | pl | en |
|---|---|---|
| `offer.archived` | Zarchiwizowana | Archived |
| `offer.archive` | Archiwizuj | Archive |
| `offer.unarchive` | Przywróć | Restore |
| `offer.archiveFailed` | Nie udało się zarchiwizować oferty | Could not archive the offer |
| `offer.unarchiveFailed` | Nie udało się przywrócić oferty | Could not restore the offer |
| `offer.delete` | Usuń | Delete |
| `offer.deleteTitle` | Usunąć ofertę? | Delete this offer? |
| `offer.deleteDescription` | Oferta i jej historia statusów zostaną usunięte na stałe. Plik CV zostaje na Dysku. | The offer and its status history will be deleted permanently. The CV file stays on Drive. |
| `offer.deleteCancel` | Anuluj | Cancel |
| `offer.deleteFailed` | Nie udało się usunąć oferty | Could not delete the offer |

- [ ] **Step 4: Testy, lint, typy**

Run: `npm test && npm run lint && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit** (po zgodzie) - `feat(web): archive, restore and delete in offer details`

---

### Task 4: Web - „Pokaż zarchiwizowane” w tabeli

**Files:**
- Modify: `web/src/features/offers/OffersTable.tsx`, `web/src/i18n/pl.ts`, `web/src/i18n/en.ts`
- Test: `web/src/features/offers/OffersTable.test.tsx`

**Interfaces:**
- Consumes: `useOffers({ status?, includeArchived? })` z Task 2.

- [ ] **Step 1: Testy:**
  - `hides archived by default` - pierwsze żądanie `GET /api/offers` nie ma parametru `include_archived` (sprawdź `new URL(request.url).searchParams`).
  - `shows archived when toggled` - zaznacz checkbox „Pokaż zarchiwizowane” → żądanie z `include_archived=true`; wiersz z `archived_at` ma odznakę „Zarchiwizowana”, wiersz bez - nie.
  - `combines status filter with archived` - status `Odrzucone` + checkbox → `status=rejected&include_archived=true`.

- [ ] **Step 2: Uruchom - failują**

Run: `npx vitest run src/features/offers/OffersTable.test.tsx`
Expected: nowe testy FAIL.

- [ ] **Step 3: Implementacja** - natywny `<input type="checkbox">` z `<label>` obok filtra statusu; odznaka `offer.archived` (z Task 3) w komórce statusu obok odznaki statusu.

Klucz: `table.showArchived` - „Pokaż zarchiwizowane” / „Show archived”.

- [ ] **Step 4: Testy, lint, typy, build**

Run: `npm test && npm run lint && npm run typecheck && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit** (po zgodzie) - `feat(web): show archived offers in the table`
