import { describe, expect, it } from 'vitest'
import { company } from '@/test/companies'
import { formatCheckedAgo, sortCompanies } from './companies'

const NOW = new Date('2026-12-03T12:00:00Z')

describe('companies', () => {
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
})
