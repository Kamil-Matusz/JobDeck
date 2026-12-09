# Nazwa CV na Dysku przy uploadzie

## Cel
Przy wgrywaniu CV z szuflady oferty użytkownik ustala nazwę pliku na Google Drive, żeby utrzymać porządek w folderze `JobDeck/CV` (zamiast nazw typu `CV_final_v3.pdf`).

- Cele: edytowalna nazwa przed wysłaniem, domyślnie nazwa wybranego pliku.
- Nie-cele: zmiana nazwy już wgranych plików, podpowiadanie nazwy z firmy/stanowiska, zmiany w zakładce biblioteki CV.
- Anty-cele: wolniejszy upload niż jedno dodatkowe kliknięcie; plik bez `.pdf` na Dysku.

## Podejścia
1. **Dwa kroki (wybrane).** Wybór pliku pokazuje pole nazwy z przyciskami „Wyślij”/„Anuluj”. Użytkownik widzi nazwę przed wysłaniem, kosztem jednego kliknięcia więcej.
2. Stałe opcjonalne pole nad przyciskiem, upload od razu. Odrzucone, bo łatwo zapomnieć wpisać nazwę przed wybraniem pliku.

## Projekt
- Backend bez zmian: `POST /api/documents` już przyjmuje opcjonalne pole `name` (puste → oryginalna nazwa, `/` → `-`, dopisywane `.pdf`).
- `useUploadDocument` przyjmuje `{ file, name }` i dokłada `name` do `FormData`.
- `CvPicker`:
  - wybór pliku: najpierw walidacja rozmiaru (za duży → komunikat jak dziś, bez kroku nazwy);
  - poprawny plik trafia do stanu `pending`; pokazuje się pole „Nazwa na Dysku”, wypełnione nazwą pliku bez `.pdf`, oraz przyciski „Wyślij” i „Anuluj”; Enter w polu wysyła;
  - „Wyślij” wgrywa plik z przyciętą nazwą i dołącza dokument do oferty; po sukcesie stan `pending` znika;
  - „Anuluj” czyści stan `pending`; błąd uploadu zostawia formularz, żeby można było ponowić.
- Teksty w `pl.ts`/`en.ts` (nazwa pola, „Wyślij”, „Anuluj”).
- Testy (`CvPicker.test.tsx`): istniejące testy uploadu przechodzą przez „Wyślij”; nowe: zmieniona nazwa trafia do `FormData`, „Anuluj” nic nie wysyła.

## Dla wykonawcy
Układ i style pola: według istniejących komponentów `Input`/`Button`.
