# Archiwizacja i usuwanie ofert - projekt

## Cel i powód
Tablica zapycha się starymi ofertami. Zakończone oferty (`rejected`, `withdrawn`) da się zarchiwizować, żeby zniknęły z tablicy, ale nie zostały utracone. Dodatkowo oferty da się usunąć z poziomu UI (API `DELETE /api/offers/{id}` już istnieje).

## Cele
- Archiwizacja pojedynczej zakończonej oferty oraz „Archiwizuj wszystkie” zakończone jednym kliknięciem.
- Zarchiwizowane oferty znikają z tablicy, ale zostają w bazie z pełną historią i statusem; można je przywrócić.
- Usuwanie oferty w UI z potwierdzeniem.

## Poza zakresem
- Archiwizacja aktywnych ofert (`saved` … `offer`).
- Automatyczna archiwizacja po czasie.
- Usuwanie pliku CV z Drive przy usuwaniu oferty (CV należy do biblioteki).

## Anty-cele
- Utrata informacji, czy oferta była odrzucona czy wycofana (dlatego nie nowy status).
- Sztuczne wpisy w historii statusów.

## Podejścia
- **A. Pole `archived_at` w `Offer` (wybrane).** Status bez zmian, migracja jednej kolumny, pełna kontrola ręczna.
- B. Nowy status `archived` - odrzucone: gubi `rejected`/`withdrawn`, zaśmieca historię.
- C. Automatyczne ukrywanie starych zakończonych na froncie - odrzucone: brak kontroli, a chodzi o przycisk.

## Projekt
**Backend**
- `Offer.archived_at: datetime | None` (UTC, timezone-aware), migracja Alembic. `OfferRead` zawiera `archived_at`.
- `POST /api/offers/{id}/archive` → `OfferRead`; 409 `offer_not_finished`, gdy status nie jest `rejected`/`withdrawn`. Ponowna archiwizacja zarchiwizowanej nie zmienia `archived_at`.
- `POST /api/offers/{id}/unarchive` → `OfferRead` (zeruje `archived_at`).
- `POST /api/offers/archive-finished` → `{"archived": n}`; archiwizuje wszystkie niezarchiwizowane `rejected`/`withdrawn`.
- `GET /api/offers` domyślnie pomija zarchiwizowane; `include_archived=true` je dołącza.
- Zmiana statusu zarchiwizowanej oferty na aktywny zeruje `archived_at` (oferta wraca na tablicę).

**Frontend**
- Tablica: w nagłówku sekcji „Zakończone” przycisk „Archiwizuj wszystkie” (nieaktywny przy 0), bez potwierdzenia, bo operacja jest odwracalna; toast z liczbą zarchiwizowanych.
- Szczegóły oferty (`OfferDrawer`): „Archiwizuj” dla zakończonych niezarchiwizowanych, „Przywróć” dla zarchiwizowanych, „Usuń” zawsze - z potwierdzeniem w `Dialog`; po usunięciu drawer się zamyka.
- Tabela: przełącznik „Pokaż zarchiwizowane” (`include_archived=true`), zarchiwizowane oznaczone odznaką „Zarchiwizowana”.
- Nowe klucze w `pl.ts` i `en.ts`; hooki w `web/src/api/hooks.ts` unieważniają `['offers']`; `npm run gen:api` po zmianach w API.

## Decyzje podjęte przez Claude (do sprawdzenia)
- Osobne endpointy archive/unarchive zamiast pola w `PATCH`.
- Zmiana statusu na aktywny automatycznie przywraca ofertę.
- `offers_count` firmy liczy też zarchiwizowane (firmy z ofertami nadal nie da się usunąć).
- Duplikat URL wskazuje także zarchiwizowaną ofertę (409 z `existing_offer_id`, jak dziś).
- „Archiwizuj wszystkie” bez potwierdzenia; „Usuń” z potwierdzeniem.

## Dla wykonawcy
Układ i wygląd przycisków, dokładne teksty, nazwy testów - zgodnie z istniejącymi wzorcami (`CompaniesView`, `Board`, MSW).
