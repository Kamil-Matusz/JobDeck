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

export const STATUS_LABELS: Record<OfferStatus, string> = {
  saved: 'Zapisane',
  applied: 'Wysłane',
  hr_interview: 'Rozmowa HR',
  tech_interview: 'Techniczna',
  offer: 'Oferta',
  rejected: 'Odrzucone',
  withdrawn: 'Wycofane',
}
