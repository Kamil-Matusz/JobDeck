# JobDeck — specyfikacja

## Cel
Prywatna aplikacja (jeden użytkownik) do śledzenia rekrutacji: firmy z linkami do stron kariery, konkretne oferty, statusy z historią oraz CV przechowywane na Google Drive i przypięte do ofert. Inspiracja: aplikujbezspiny.pl (Applikon).

## Cele / nie-cele
- **Cele:** szybkie dodanie oferty (link + firma + stanowisko), widok kanban i tabela, historia zmian statusu, upload CV na Drive i przypięcie wersji CV do oferty, dostęp z telefonu.
- **Nie-cele (na teraz):** wielu użytkowników, wtyczka do przeglądarki, przypomnienia/cron, parsowanie ofert ze stron.
- **Anty-cele:** aplikacja ma NIE mieć dostępu do całego Drive użytkownika; nikt poza właścicielem nie może się zalogować.

## Decyzje
- **Backend:** Python 3.12, FastAPI, SQLModel, Alembic, Authlib (Google OAuth), google-api-python-client.
- **Baza:** PostgreSQL — Neon (produkcja), Docker Postgres lokalnie i w testach.
- **Frontend:** React + Vite + TypeScript, Tailwind + shadcn/ui, TanStack Query, dnd-kit, typy z OpenAPI (`openapi-typescript`).
- **Hosting:** Vercel, dwa projekty z jednego repo: `web` (statyczny Vite) i `api` (FastAPI). `web` przepisuje `/api/*` na projekt `api`, więc przeglądarka widzi jedną domenę (brak CORS, proste ciasteczka).
- **CV (decyzja projektowa):** biblioteka CV. Każdy plik to `Document` w folderze Drive `JobDeck/CV`. Oferta wskazuje jeden dokument (`cv_document_id`). Obsługuje oba style pracy: wielokrotne użycie tej samej wersji i osobne CV pod konkretną ofertę (upload nowego + przypięcie).

## Model danych
- `Company`: id, name (unikalna), careers_url?, notes, created_at
- `Offer`: id, company_id, title, url (unikalny), salary_text?, work_mode (`remote|hybrid|onsite`)?, source?, status, applied_at?, notes, cv_document_id?, created_at, updated_at
- `StatusChange`: id, offer_id, from_status?, to_status, changed_at
- `Document`: id, name, drive_file_id, web_view_link, created_at
- `GoogleCredential`: id=1, email, refresh_token (zaszyfrowany Fernet), updated_at

## Statusy (kolejność kolumn)
`saved` Zapisane → `applied` Wysłane → `hr_interview` Rozmowa HR → `tech_interview` Techniczna → `offer` Oferta; zakończone: `rejected` Odrzucone, `withdrawn` Wycofane.

## Bezpieczeństwo
- Logowanie Google, dozwolony tylko adres z `ALLOWED_EMAIL`.
- Zakresy OAuth: `openid email profile https://www.googleapis.com/auth/drive.file`, `access_type=offline`.
- Projekt Google Cloud w trybie „In production” (w trybie „Testing” refresh token wygasa po 7 dniach).
