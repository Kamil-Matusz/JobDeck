import type { CompanyRead } from '@/api/hooks'

export function company(overrides: Partial<CompanyRead>): CompanyRead {
  return {
    id: 1,
    name: 'Acme',
    careers_url: null,
    notes: '',
    created_at: '2026-11-01T10:00:00Z',
    last_checked_at: null,
    offers_count: 0,
    ...overrides,
  }
}
