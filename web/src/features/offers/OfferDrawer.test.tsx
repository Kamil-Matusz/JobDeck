import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { OfferDetail } from '@/api/hooks'
import { server } from '@/test/msw'
import { offer } from '@/test/offers'
import { renderWithQuery } from '@/test/render'
import { OfferDrawer } from './OfferDrawer'

function detail(overrides: Partial<OfferDetail> = {}): OfferDetail {
  return {
    ...offer({ id: 1, title: 'Frontend Developer', status: 'hr_interview', notes: 'Pierwsza notatka' }),
    history: [
      { from_status: 'applied', to_status: 'hr_interview', changed_at: '2026-11-20T10:00:00Z' },
      { from_status: null, to_status: 'saved', changed_at: '2026-11-01T10:00:00Z' },
      { from_status: 'saved', to_status: 'applied', changed_at: '2026-11-10T10:00:00Z' },
    ],
    cv: null,
    ...overrides,
  }
}

function mockOffer(data: OfferDetail) {
  server.use(
    http.get('/api/offers/1', () => HttpResponse.json(data)),
    http.get('/api/documents', () => HttpResponse.json([])),
  )
}

describe('OfferDrawer', () => {
  it('shows the status history oldest first', async () => {
    mockOffer(detail())
    renderWithQuery(<OfferDrawer offerId={1} onClose={() => {}} />)

    const history = await screen.findByRole('list', { name: 'Historia statusów' })
    const entries = within(history)
      .getAllByRole('listitem')
      .map((li) => li.querySelector('[data-slot="status-change"]')?.textContent)
    expect(entries).toEqual(['Zapisane', 'Zapisane → Wysłane', 'Wysłane → Rozmowa HR'])
  })

  it('has a Polish close button', async () => {
    mockOffer(detail())
    renderWithQuery(<OfferDrawer offerId={1} onClose={() => {}} />)

    expect(await screen.findByRole('button', { name: 'Zamknij' })).toBeInTheDocument()
  })

  it('links to the original offer', async () => {
    mockOffer(detail())
    renderWithQuery(<OfferDrawer offerId={1} onClose={() => {}} />)

    const link = await screen.findByRole('link', { name: /Otwórz ofertę/ })
    expect(link).toHaveAttribute('href', 'https://acme.pl/praca/1')
  })

  it('saves notes when the field loses focus', async () => {
    mockOffer(detail())
    const sent: unknown[] = []
    server.use(
      http.patch('/api/offers/1', async ({ request }) => {
        sent.push(await request.json())
        return HttpResponse.json(offer({ id: 1 }))
      }),
    )
    renderWithQuery(<OfferDrawer offerId={1} onClose={() => {}} />)

    const notes = await screen.findByLabelText('Notatki')
    await userEvent.clear(notes)
    await userEvent.type(notes, 'Rozmowa w piątek')
    expect(sent).toEqual([])
    await userEvent.tab()

    await expect.poll(() => sent).toEqual([{ notes: 'Rozmowa w piątek' }])
  })

  it('saves notes when the drawer is closed with Escape while typing', async () => {
    mockOffer(detail())
    const sent: unknown[] = []
    server.use(
      http.patch('/api/offers/1', async ({ request }) => {
        sent.push(await request.json())
        return HttpResponse.json(offer({ id: 1 }))
      }),
    )
    function Harness() {
      const [offerId, setOfferId] = useState<number | null>(1)
      return <OfferDrawer offerId={offerId} onClose={() => setOfferId(null)} />
    }
    renderWithQuery(<Harness />)

    const notes = await screen.findByLabelText('Notatki')
    await userEvent.clear(notes)
    await userEvent.type(notes, 'Oddzwonić{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await expect.poll(() => sent).toEqual([{ notes: 'Oddzwonić' }])
  })
})
