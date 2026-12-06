import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { OfferDetail } from '@/api/hooks'
import { Toaster } from '@/components/ui/sonner'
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

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Zarchiwizować ofertę?' })).not.toBeInTheDocument())
    await expect.poll(() => sent).toEqual([{ notes: 'Oddzwonić' }])
  })

  describe('archive and delete', () => {
    function renderDrawer(onClose = () => {}) {
      renderWithQuery(
        <>
          <OfferDrawer offerId={1} onClose={onClose} />
          <Toaster />
        </>,
      )
    }

    function mockArchivable(initial: OfferDetail) {
      let current = initial
      const calls: string[] = []
      server.use(
        http.get('/api/offers/1', () => HttpResponse.json(current)),
        http.get('/api/documents', () => HttpResponse.json([])),
        http.post('/api/offers/1/archive', () => {
          calls.push('archive')
          current = { ...current, archived_at: '2026-12-03T10:00:00Z' }
          return HttpResponse.json(current)
        }),
        http.post('/api/offers/1/archive-and-trash-cv', () => {
          calls.push('archive-and-trash-cv')
          current = { ...current, archived_at: '2026-12-03T10:00:00Z', cv_document_id: null, cv: null }
          return HttpResponse.json(current)
        }),
        http.post('/api/offers/1/unarchive', () => {
          current = { ...current, archived_at: null }
          return HttpResponse.json(current)
        }),
      )
      return calls
    }

    it('archives a finished offer', async () => {
      mockArchivable(detail({ status: 'rejected' }))
      renderDrawer()

      await userEvent.click(await screen.findByRole('button', { name: 'Archiwizuj' }))

      expect(await screen.findByText('Zarchiwizowana')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Przywróć' })).toBeInTheDocument()
    })

    function withCv(offersCount: number) {
      return detail({
        status: 'rejected',
        cv_document_id: 5,
        cv: {
          id: 5,
          name: 'CV Firma X.pdf',
          web_view_link: 'https://drive.google.com/file/d/5/view',
          created_at: '2026-11-01T10:00:00Z',
          offers_count: offersCount,
        },
      })
    }

    it('offers to trash a CV used only by this offer', async () => {
      const calls = mockArchivable(withCv(1))
      renderDrawer()

      await userEvent.click(await screen.findByRole('button', { name: 'Archiwizuj' }))
      const dialog = await screen.findByRole('dialog', { name: 'Zarchiwizować ofertę?' })
      expect(dialog).toHaveTextContent('CV Firma X.pdf')
      await userEvent.click(within(dialog).getByRole('button', { name: 'Archiwizuj i usuń CV' }))

      expect(await screen.findByText('Zarchiwizowana')).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'Zarchiwizować ofertę?' })).not.toBeInTheDocument()
      expect(calls).toEqual(['archive-and-trash-cv'])
    })

    it('archives without trashing the CV when asked', async () => {
      const calls = mockArchivable(withCv(1))
      renderDrawer()

      await userEvent.click(await screen.findByRole('button', { name: 'Archiwizuj' }))
      const dialog = await screen.findByRole('dialog', { name: 'Zarchiwizować ofertę?' })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Archiwizuj' }))

      expect(await screen.findByText('Zarchiwizowana')).toBeInTheDocument()
      expect(calls).toEqual(['archive'])
    })

    it('archives right away when the CV is used by other offers', async () => {
      mockArchivable(withCv(2))
      renderDrawer()

      await userEvent.click(await screen.findByRole('button', { name: 'Archiwizuj' }))

      expect(await screen.findByText('Zarchiwizowana')).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'Zarchiwizować ofertę?' })).not.toBeInTheDocument()
    })

    it('asks to reconnect Google when trashing the CV needs reauth', async () => {
      mockArchivable(withCv(1))
      server.use(
        http.post('/api/offers/1/archive-and-trash-cv', () =>
          HttpResponse.json({ detail: 'google_reauth_required' }, { status: 401 }),
        ),
      )
      renderDrawer()

      await userEvent.click(await screen.findByRole('button', { name: 'Archiwizuj' }))
      const dialog = await screen.findByRole('dialog', { name: 'Zarchiwizować ofertę?' })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Archiwizuj i usuń CV' }))

      expect(
        await within(dialog).findByRole('link', { name: 'Połącz ponownie z Google' }),
      ).toHaveAttribute('href', '/api/auth/login')
    })

    it('hides archive for an active offer', async () => {
      mockOffer(detail({ status: 'hr_interview' }))
      renderDrawer()
      await screen.findByRole('button', { name: 'Usuń' })

      expect(screen.queryByRole('button', { name: 'Archiwizuj' })).not.toBeInTheDocument()
    })

    it('restores an archived offer', async () => {
      mockArchivable(detail({ status: 'rejected', archived_at: '2026-12-01T10:00:00Z' }))
      renderDrawer()
      expect(await screen.findByText('Zarchiwizowana')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Przywróć' }))

      await waitFor(() => expect(screen.queryByText('Zarchiwizowana')).not.toBeInTheDocument())
      expect(screen.getByRole('button', { name: 'Archiwizuj' })).toBeInTheDocument()
    })

    it('shows a toast when archive fails', async () => {
      mockOffer(detail({ status: 'withdrawn' }))
      server.use(
        http.post('/api/offers/1/archive', () =>
          HttpResponse.json({ detail: 'boom' }, { status: 500 }),
        ),
      )
      renderDrawer()

      await userEvent.click(await screen.findByRole('button', { name: 'Archiwizuj' }))

      expect(await screen.findByText('Nie udało się zarchiwizować oferty')).toBeInTheDocument()
    })

    it('deletes after confirmation', async () => {
      mockOffer(detail())
      let deleted = false
      server.use(
        http.delete('/api/offers/1', () => {
          deleted = true
          return new HttpResponse(null, { status: 204 })
        }),
      )
      const onClose = vi.fn()
      renderDrawer(onClose)

      await userEvent.click(await screen.findByRole('button', { name: 'Usuń' }))
      const dialog = await screen.findByRole('dialog', { name: 'Usunąć ofertę?' })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Usuń' }))

      await waitFor(() => expect(onClose).toHaveBeenCalled())
      expect(deleted).toBe(true)
    })

    it('cancel keeps the offer', async () => {
      mockOffer(detail())
      let deleted = false
      server.use(
        http.delete('/api/offers/1', () => {
          deleted = true
          return new HttpResponse(null, { status: 204 })
        }),
      )
      const onClose = vi.fn()
      renderDrawer(onClose)

      await userEvent.click(await screen.findByRole('button', { name: 'Usuń' }))
      const dialog = await screen.findByRole('dialog', { name: 'Usunąć ofertę?' })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Anuluj' }))

      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Usunąć ofertę?' })).not.toBeInTheDocument(),
      )
      expect(onClose).not.toHaveBeenCalled()
      expect(deleted).toBe(false)
      expect(screen.getByRole('button', { name: 'Usuń' })).toHaveFocus()
    })

    it('keeps focus on the archive button after archiving', async () => {
      mockArchivable(detail({ status: 'rejected' }))
      renderDrawer()

      await userEvent.click(await screen.findByRole('button', { name: 'Archiwizuj' }))

      const restore = await screen.findByRole('button', { name: 'Przywróć' })
      expect(restore).toHaveFocus()
    })

    it('shows a toast when delete fails', async () => {
      mockOffer(detail())
      server.use(
        http.delete('/api/offers/1', () => HttpResponse.json({ detail: 'boom' }, { status: 500 })),
      )
      const onClose = vi.fn()
      renderDrawer(onClose)

      await userEvent.click(await screen.findByRole('button', { name: 'Usuń' }))
      const dialog = await screen.findByRole('dialog', { name: 'Usunąć ofertę?' })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Usuń' }))

      expect(await screen.findByText('Nie udało się usunąć oferty')).toBeInTheDocument()
      expect(onClose).not.toHaveBeenCalled()
    })
  })
})
