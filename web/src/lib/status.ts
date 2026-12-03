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
