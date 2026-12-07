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

// Od neutralnego przez złoto do zieleni, żeby było widać postęp; zakończone są wyciszone.
export const STATUS_COLOR: Record<OfferStatus, string> = {
  saved: 'var(--color-ash)',
  applied: 'var(--color-gold)',
  hr_interview: 'var(--color-sage)',
  tech_interview: 'var(--color-olive)',
  offer: 'var(--color-forest)',
  rejected: 'var(--color-clay)',
  withdrawn: 'var(--color-mute)',
}
