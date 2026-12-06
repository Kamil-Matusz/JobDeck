# Nazwa CV na Dysku przy uploadzie: plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przed wgraniem CV użytkownik ustala nazwę pliku na Google Drive.

**Architecture:** Tylko frontend. `useUploadDocument` wysyła pole `name`, które backend już obsługuje. `CvPicker` po wyborze pliku pokazuje formularz z nazwą zamiast wysyłać plik od razu.

**Tech Stack:** React 19, TanStack Query, react-i18next, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-06-cv-upload-name-design.md`

## Global Constraints

- Brak tekstów na sztywno: klucze w `web/src/i18n/pl.ts` i `en.ts`.
- Backend bez zmian.

## Review Focus

- Nazwa z polskimi znakami i `/` trafia do `FormData` bez zmian (sanityzacja jest w backendzie).
- Błąd uploadu zostawia formularz z nazwą, żeby można było ponowić.
- Za duży plik nie pokazuje formularza nazwy.

---

### Task 1: Nazwa pliku w formularzu uploadu

**Files:**
- Modify: `web/src/api/hooks.ts` (`useUploadDocument`)
- Modify: `web/src/features/cv/CvPicker.tsx`
- Modify: `web/src/i18n/pl.ts`, `web/src/i18n/en.ts` (`cv.driveName`, `cv.send`, `cv.cancel`)
- Test: `web/src/features/cv/CvPicker.test.tsx`

**Interfaces:**
- Produces: `useUploadDocument().mutateAsync({ file: File, name: string })`

- [ ] **Step 1: Testy.** `stubUpload` zapisuje też `FormData.get('name')`. Istniejące testy uploadu klikają „Wyślij” po wyborze pliku. Nowe testy:
  - `prefills the Drive name from the file name`: dla `CV Łódź.pdf` pole „Nazwa na Dysku” ma wartość `CV Łódź`, a wysłana nazwa to `CV Łódź`;
  - `sends the typed Drive name on Enter`: wpisana nazwa `CV - Firma X / Backend` + Enter trafia do `name`;
  - `cancel sends nothing`: „Anuluj” chowa pole, `uploaded` jest puste;
  - w teście 415 pole nazwy zostaje widoczne po błędzie;
  - w teście 4 MB pole nazwy się nie pokazuje.
- [ ] **Step 2:** `npx vitest run src/features/cv/CvPicker.test.tsx`: oczekiwane FAIL.
- [ ] **Step 3: Implementacja.** Stan `pending: File | null` i `name: string` w `CvPicker`; `<form>` z `Input` i przyciskami; submit wywołuje `upload.mutateAsync({ file, name: name.trim() })`, potem `setCv`, potem czyści `pending`.
- [ ] **Step 4:** `npm test && npm run lint && npm run typecheck`: oczekiwane PASS.
