import { describe, expect, it } from 'vitest'
import type { OfferRead } from '@/api/hooks'
import { offer } from '@/test/offers'
import { groupByStatus, moveOffer } from './board'

describe('groupByStatus', () => {
  it('returns all 7 statuses, including empty ones', () => {
    const groups = groupByStatus([offer({ id: 1, status: 'applied' })])

    expect(Object.keys(groups)).toEqual([
      'saved',
      'applied',
      'hr_interview',
      'tech_interview',
      'offer',
      'rejected',
      'withdrawn',
    ])
    expect(groups.applied.map((o) => o.id)).toEqual([1])
    expect(groups.saved).toEqual([])
  })
})

describe('moveOffer', () => {
  it('returns a new list with the offer moved and leaves the input untouched', () => {
    const offers: OfferRead[] = [offer({ id: 1, status: 'saved' }), offer({ id: 2, status: 'saved' })]
    const snapshot = structuredClone(offers)

    const moved = moveOffer(offers, 1, 'applied')

    expect(moved.map((o) => [o.id, o.status])).toEqual([
      [1, 'applied'],
      [2, 'saved'],
    ])
    expect(offers).toEqual(snapshot)
    expect(moved[1]).toBe(offers[1])
  })
})
