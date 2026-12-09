import type { OfferStatus } from '@/api/hooks'

export const STATUS_ORDER: OfferStatus[] = [
  'saved',
  'applied',
  'hr_interview',
  'tech_interview',
  'offer',
  'rejected',
  'withdrawn',
]

export const FINISHED_STATUSES: OfferStatus[] = ['rejected', 'withdrawn']

// From neutral through gold to green so progress is visible; finished statuses are muted.
export const STATUS_COLOR: Record<OfferStatus, string> = {
  saved: 'var(--color-ash)',
  applied: 'var(--color-gold)',
  hr_interview: 'var(--color-sage)',
  tech_interview: 'var(--color-olive)',
  offer: 'var(--color-forest)',
  rejected: 'var(--color-clay)',
  withdrawn: 'var(--color-mute)',
}
