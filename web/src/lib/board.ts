import type { OfferRead, OfferStatus } from '@/api/hooks'
import { STATUS_ORDER } from './status'

export function groupByStatus(offers: OfferRead[]): Record<OfferStatus, OfferRead[]> {
  const groups = Object.fromEntries(STATUS_ORDER.map((s) => [s, [] as OfferRead[]])) as Record<
    OfferStatus,
    OfferRead[]
  >
  for (const offer of offers) groups[offer.status].push(offer)
  return groups
}

export function moveOffer(offers: OfferRead[], id: number, to: OfferStatus): OfferRead[] {
  return offers.map((o) => (o.id === id ? { ...o, status: to } : o))
}
