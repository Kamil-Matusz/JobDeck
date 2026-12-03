import type { CompanyRead } from '@/api/hooks'

const DAY_MS = 86_400_000

export function daysSince(iso: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS))
}

export function formatCheckedAgo(iso: string, now: Date, language: string): string {
  return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(
    -daysSince(iso, now),
    'day',
  )
}

function checkedTime(company: CompanyRead): number {
  return company.last_checked_at ? new Date(company.last_checked_at).getTime() : -Infinity
}

export function sortCompanies(companies: CompanyRead[]): CompanyRead[] {
  return [...companies].sort(
    (a, b) =>
      checkedTime(a) - checkedTime(b) || a.name.localeCompare(b.name, 'pl', { sensitivity: 'base' }),
  )
}
