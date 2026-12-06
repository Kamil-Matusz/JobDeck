# Usuwanie CV z Dysku przy archiwizacji oferty

## Cel
Przy archiwizacji zakończonej oferty użytkownik może od razu wyrzucić jej CV z Dysku, zamiast odpinać je ręcznie i usuwać w zakładce CV.

- Cele: jedno kliknięcie „archiwizuj i usuń CV” dla oferty, której CV nie jest przypięte nigdzie indziej.
- Nie-cele: zmiany w „Archiwizuj wszystkie”, usuwanie CV używanego przez inne oferty.
- Anty-cele: utrata CV potrzebnego innej ofercie; zarchiwizowana oferta bez CV, gdy Drive zawiódł (operacja ma być „wszystko albo nic”).

## Podejścia
1. **Backend w jednym żądaniu (wybrane).** Osobny endpoint `POST /api/offers/{id}/archive-and-trash-cv` najpierw przenosi plik do kosza na Dysku, potem w jednej transakcji odpina CV, usuwa rekord `Document` i archiwizuje. Przy błędzie Drive nic się nie zmienia.
2. Frontend składa trzy wywołania (archiwizacja, odpięcie, usunięcie). Odrzucone: przy błędzie w połowie zostaje stan pośredni.

## Projekt
- API: nowy `POST /api/offers/{offer_id}/archive-and-trash-cv`; `/archive` bez zmian. Osobny endpoint, bo zależność Drive zwraca 401 bez zapisanego tokenu Google, a zwykła archiwizacja nie może od niej zależeć.
  - oferta niezakończona → `409 offer_not_finished` (jak dziś);
  - oferta bez CV → po prostu archiwizacja;
  - CV przypięte też do innej oferty → `409 document_in_use`, nic nie zmienione;
  - `DriveAuthError` → `401 google_reauth_required`, nic nie zmienione;
  - sukces: plik w koszu Dysku, `cv_document_id = null`, rekord `Document` usunięty, `archived_at` ustawione.
- Web (`OfferDrawer`): gdy oferta ma CV i `cv.offers_count === 1`, „Archiwizuj” otwiera okno „Zarchiwizować ofertę?” z opisem (CV trafi do kosza na Dysku, oferta straci przypięte CV) i przyciskami „Anuluj”, „Archiwizuj” oraz „Archiwizuj i usuń CV”. W pozostałych przypadkach „Archiwizuj” działa jak dziś. Błąd reauth pokazuje w oknie `ReauthNotice`, inne błędy toast `offer.archiveFailed`.
- Teksty w `pl.ts`/`en.ts`.
- Testy: API (wszystkie przypadki wyżej, z `fake_drive`), web (okno tylko gdy CV jest wyłącznie tej oferty, oba warianty wysyłają właściwe żądanie, reauth).
