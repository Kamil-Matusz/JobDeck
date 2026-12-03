# Widok „Firmy” z datą ostatniego sprawdzenia - projekt

## Cel
Osobny widok z listą firm i linkami do ich stron kariery, przeglądany regularnie w poszukiwaniu nowych ogłoszeń. Lista pokazuje, kiedy ostatnio sprawdzałem daną firmę, i podsuwa na górę te, do których dawno nie zaglądałem.

## Cele / poza zakresem
- Cele: dodawanie firmy (nazwa, link do kariery, notatki), edycja, usuwanie, oznaczanie „Sprawdzone”, sortowanie od najdawniej sprawdzanych.
- Poza zakresem: automatyczne pobieranie ogłoszeń ze stron kariery, przypomnienia, historia sprawdzeń (trzymamy tylko ostatnią datę), router / osobne URL-e widoków.
- Anty-cel: zmiana zachowania szybkiego dodawania firmy w formularzu oferty (zostaje sama nazwa).

## Podejścia
- **A.** Zakładka „Firmy” tylko na froncie, bez zmian w API.
- **B (wybrane).** To samo plus pole `last_checked_at` i przycisk „Sprawdzone”, sortowanie od najdawniej sprawdzanych. Wybrane, bo przy regularnym przeglądaniu wielu firm bez tej daty nie widać, gdzie dawno nie zaglądałem.

## Backend
- `Company.last_checked_at: datetime | None` (UTC, `DateTime(timezone=True)`), migracja Alembic.
- `CompanyRead` dostaje `last_checked_at: datetime | None`.
- `POST /api/companies/{id}/checked` → `CompanyRead`; serwer ustawia `last_checked_at = utcnow()` (klient nie wysyła daty). 404 `company_not_found` dla nieistniejącej firmy.
- `GET /api/companies` bez zmian (sortowanie po nazwie, z tego korzysta select w formularzu oferty).
- Testy: `test_mark_checked_sets_timestamp`, `test_mark_checked_404`, `test_new_company_never_checked`.

## Frontend
- Trzeci przycisk w przełączniku widoków w `App.tsx`: `board | table | companies`.
- `features/companies/CompaniesView.tsx`: formularz dodawania u góry, pod nim tabela: Firma · Strona kariery (link `target="_blank" rel="noopener noreferrer"`, „-” gdy brak) · Ostatnio sprawdzone · Oferty · Notatki · akcje [Sprawdzone] [Edytuj] [Usuń].
- Sortowanie po stronie klienta: najpierw nigdy niesprawdzone, potem `last_checked_at` rosnąco, remis → nazwa.
- „Ostatnio sprawdzone” jako czas względny (`Intl.RelativeTimeFormat` w języku UI: „3 dni temu” / „3 days ago”), „nigdy” gdy `null`.
- „Sprawdzone” to jawny przycisk (moja decyzja: samo otwarcie linku nie znaczy, że przejrzałem ogłoszenia).
- Edycja w `Dialog` (nazwa, link, notatki), wysyła `PATCH`. „Usuń” jest wyłączone z podpowiedzią, gdy `offers_count > 0`.
- `CompanyForm` dostaje opcjonalny tryb z polami link i notatki (w widoku Firm); w `OfferForm` zostaje sama nazwa.
- Hooki: `useUpdateCompany`, `useDeleteCompany`, `useMarkCompanyChecked` (invalidują `['companies']`). Typy regenerowane `npm run gen:api`.
- Wszystkie teksty w `pl.ts` i `en.ts`.
- Testy (MSW): dodanie firmy z linkiem, kolejność (niesprawdzone na górze), „Sprawdzone” wywołuje endpoint i przesuwa firmę na dół, „Usuń” wyłączone dla firmy z ofertami, błąd 409 przy duplikacie nazwy.

## Pozostawione wykonawcy
Dokładny wygląd tabeli na wąskich ekranach, treść komunikatów błędów.
