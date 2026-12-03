import type { OfferRead } from '@/api/hooks'

export function offer(overrides: Partial<OfferRead>): OfferRead {
  return {
    id: 1,
    company_id: 1,
    company_name: 'Acme',
    title: 'Frontend Developer',
    url: 'https://acme.pl/praca/1',
    salary_text: null,
    work_mode: null,
    source: null,
    status: 'saved',
    applied_at: null,
    notes: '',
    archived_at: null,
    cv_document_id: null,
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    ...overrides,
  }
}
