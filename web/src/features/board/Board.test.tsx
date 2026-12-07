import type { DragEndEvent } from '@dnd-kit/core'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OfferRead, OfferStatus } from '@/api/hooks'
import { Toaster } from '@/components/ui/sonner'
import { server } from '@/test/msw'
import { offer } from '@/test/offers'
import { renderWithQuery } from '@/test/render'
import { Board } from './Board'

let onDragEnd: ((event: DragEndEvent) => void) | undefined

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>()
  return {
    ...actual,
    DndContext: (props: Parameters<typeof actual.DndContext>[0]) => {
      onDragEnd = props.onDragEnd
      return <actual.DndContext {...props} />
    },
  }
})

function drop(offerId: number, to: OfferStatus) {
  act(() => onDragEnd?.({ active: { id: offerId }, over: { id: to } } as DragEndEvent))
}

function touch(type: string, clientX: number, clientY: number) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  const touches = [{ clientX, clientY }]
  Object.defineProperties(event, { touches: { value: touches }, changedTouches: { value: touches } })
  return event
}

function column(name: string) {
  return screen.getByRole('region', { name })
}

async function finishedCount(count: number) {
  const summary = (await screen.findByText('Zakończone')).closest('summary')!
  await waitFor(() => expect(within(summary).getByText(String(count))).toBeInTheDocument())
  return summary
}

function mockOffers(offers: OfferRead[], patchStatus: number) {
  server.use(
    http.get('/api/offers', () => HttpResponse.json(offers)),
    http.patch('/api/offers/:id/status', async ({ params, request }) => {
      if (patchStatus !== 200) return HttpResponse.json({ detail: 'boom' }, { status: patchStatus })
      const { status } = (await request.json()) as { status: OfferStatus }
      const target = offers.find((o) => o.id === Number(params.id))!
      target.status = status
      return HttpResponse.json(target)
    }),
  )
}

describe('Board', () => {
  beforeEach(() => {
    onDragEnd = undefined
  })

  it('moves the card to the column it was dropped on', async () => {
    mockOffers([offer({ id: 1, title: 'Frontend Developer', status: 'saved' })], 200)
    renderWithQuery(<Board />)
    await screen.findByText('Frontend Developer')
    expect(within(column('Zapisane')).getByText('Frontend Developer')).toBeInTheDocument()

    drop(1, 'applied')

    await waitFor(() =>
      expect(within(column('Wysłane')).getByText('Frontend Developer')).toBeInTheDocument(),
    )
    expect(within(column('Zapisane')).queryByText('Frontend Developer')).not.toBeInTheDocument()
  })

  it('puts the card back and shows a toast when the status change fails', async () => {
    mockOffers([offer({ id: 1, title: 'Frontend Developer', status: 'saved' })], 500)
    renderWithQuery(
      <>
        <Board />
        <Toaster />
      </>,
    )
    await screen.findByText('Frontend Developer')
    expect(within(column('Zapisane')).getByText('Frontend Developer')).toBeInTheDocument()

    drop(1, 'applied')

    expect(await screen.findByText('Nie udało się zmienić statusu')).toBeInTheDocument()
    expect(within(column('Zapisane')).getByText('Frontend Developer')).toBeInTheDocument()
    expect(within(column('Wysłane')).queryByText('Frontend Developer')).not.toBeInTheDocument()
  })

  it('shows work mode and salary on the card and a drop hint in empty columns', async () => {
    mockOffers(
      [offer({ id: 1, status: 'saved', work_mode: 'remote', salary_text: '12-15k PLN' })],
      200,
    )
    renderWithQuery(<Board />)

    const saved = await screen.findByRole('region', { name: 'Zapisane' })
    expect(saved).toHaveTextContent('Zdalnie')
    expect(saved).toHaveTextContent('12-15k PLN')
    expect(within(saved).queryByText('Przeciągnij tu ofertę')).not.toBeInTheDocument()
    expect(within(column('Wysłane')).getByText('Przeciągnij tu ofertę')).toBeInTheDocument()
  })

  it('keeps rejected and withdrawn in a collapsible "Zakończone" section', async () => {
    mockOffers([offer({ id: 1, title: 'Odpadło', status: 'rejected' })], 200)
    renderWithQuery(<Board />)

    const finished = (await screen.findByText(/Zakończone/)).closest('details')!
    expect(finished).not.toHaveAttribute('open')
    expect(within(finished).getByRole('region', { name: 'Odrzucone' })).toHaveTextContent('Odpadło')
    expect(within(finished).getByRole('region', { name: 'Wycofane' })).toBeInTheDocument()
  })

  it('keeps a touch drag alive when the browser cancels the pointer to scroll', async () => {
    mockOffers([offer({ id: 1, title: 'Frontend Developer', status: 'saved' })], 200)
    renderWithQuery(<Board />)
    const card = (await screen.findByText('Frontend Developer')).closest('[aria-roledescription]')!

    // Order of events on a phone: pointerdown, then touchstart; after the hold the browser
    // starts panning (touch-action allows it) and fires pointercancel.
    fireEvent.pointerDown(card, { isPrimary: true, button: 0, clientX: 10, clientY: 10 })
    fireEvent(card, touch('touchstart', 10, 10))
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)))
    fireEvent.pointerCancel(document)
    fireEvent(card, touch('touchmove', 12, 40))

    // dnd-kit marks the card aria-pressed only while it is being dragged
    expect(card).toHaveAttribute('aria-pressed', 'true')
  })

  it('rolls back only the failed card when two drags overlap', async () => {
    const offers = [
      offer({ id: 1, title: 'Pierwsza', status: 'saved' }),
      offer({ id: 2, title: 'Druga', status: 'saved' }),
    ]
    let release!: () => void
    const secondSaved = new Promise<void>((resolve) => (release = resolve))
    server.use(
      http.get('/api/offers', () => HttpResponse.json(offers)),
      http.patch('/api/offers/1/status', () => HttpResponse.json({ detail: 'boom' }, { status: 500 })),
      http.patch('/api/offers/2/status', async () => {
        await secondSaved
        offers[1] = { ...offers[1], status: 'applied' }
        return HttpResponse.json(offers[1])
      }),
    )
    renderWithQuery(<Board />)
    await screen.findByText('Pierwsza')

    drop(1, 'applied')
    drop(2, 'applied')

    await waitFor(() => expect(within(column('Zapisane')).getByText('Pierwsza')).toBeInTheDocument())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(within(column('Wysłane')).getByText('Druga')).toBeInTheDocument()

    release()
    await waitFor(() => expect(within(column('Wysłane')).getByText('Druga')).toBeInTheDocument())
  })

  it('keeps showing cached cards when a background refresh fails', async () => {
    let calls = 0
    server.use(
      http.get('/api/offers', () =>
        ++calls === 1
          ? HttpResponse.json([offer({ id: 1, title: 'Frontend Developer', status: 'saved' })])
          : HttpResponse.json({ detail: 'boom' }, { status: 500 }),
      ),
      http.patch('/api/offers/1/status', () => HttpResponse.json({ detail: 'boom' }, { status: 500 })),
    )
    renderWithQuery(<Board />)
    await screen.findByText('Frontend Developer')

    drop(1, 'applied')

    expect(await screen.findByText('Nie udało się odświeżyć ofert')).toBeInTheDocument()
    expect(within(column('Zapisane')).getByText('Frontend Developer')).toBeInTheDocument()
  })

  it('lets a keyboard user pick up a card with Space and announces it in Polish', async () => {
    mockOffers([offer({ id: 1, title: 'Frontend Developer', status: 'saved' })], 200)
    renderWithQuery(<Board />)
    const card = (await screen.findByText('Frontend Developer')).closest('[aria-roledescription]')!

    ;(card as HTMLElement).focus()
    await userEvent.keyboard(' ')

    expect(card).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText(/Podniesiono ofertę Frontend Developer/)).toBeInTheDocument()
  })

  it('opens the finished section while a card is dragged so it can be dropped there', async () => {
    mockOffers([offer({ id: 1, title: 'Frontend Developer', status: 'saved' })], 200)
    renderWithQuery(<Board />)
    const card = (await screen.findByText('Frontend Developer')).closest('[aria-roledescription]')!
    const finished = screen.getByText(/Zakończone/).closest('details')!
    expect(finished).not.toHaveAttribute('open')

    ;(card as HTMLElement).focus()
    await userEvent.keyboard(' ')
    expect(finished).toHaveAttribute('open')

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(finished).not.toHaveAttribute('open'))
  })

  describe('archive all', () => {
    function mockArchive(status: number) {
      let offers = [
        offer({ id: 1, title: 'Odpadło', status: 'rejected' }),
        offer({ id: 2, title: 'Czeka', status: 'saved' }),
      ]
      server.use(
        http.get('/api/offers', () => HttpResponse.json(offers)),
        http.post('/api/offers/archive-finished', () => {
          if (status !== 200) return HttpResponse.json({ detail: 'boom' }, { status })
          offers = offers.filter((o) => o.status !== 'rejected')
          return HttpResponse.json({ archived: 1 })
        }),
      )
    }

    function renderBoard() {
      renderWithQuery(
        <>
          <Board />
          <Toaster />
        </>,
      )
    }

    it('archives all finished offers', async () => {
      mockArchive(200)
      renderBoard()
      await finishedCount(1)

      await userEvent.click(screen.getByRole('button', { name: 'Archiwizuj wszystkie' }))

      expect(await screen.findByText('Zarchiwizowane oferty: 1')).toBeInTheDocument()
      await finishedCount(0)
      expect(screen.getByText('Czeka')).toBeInTheDocument()
    })

    it('disables archive all when nothing is finished', async () => {
      server.use(
        http.get('/api/offers', () => HttpResponse.json([offer({ id: 2, status: 'saved' })])),
      )
      renderWithQuery(<Board />)
      await finishedCount(0)

      expect(screen.getByRole('button', { name: 'Archiwizuj wszystkie' })).toBeDisabled()
    })

    it('shows a toast when archive all fails', async () => {
      mockArchive(500)
      renderBoard()
      await finishedCount(1)

      await userEvent.click(screen.getByRole('button', { name: 'Archiwizuj wszystkie' }))

      expect(await screen.findByText('Nie udało się zarchiwizować ofert')).toBeInTheDocument()
      await finishedCount(1)
    })

    it('archive all does not toggle the finished section', async () => {
      mockArchive(200)
      renderBoard()
      const finished = (await finishedCount(1)).closest('details')!

      await userEvent.click(screen.getByRole('button', { name: 'Archiwizuj wszystkie' }))

      await finishedCount(0)
      expect(finished).not.toHaveAttribute('open')
    })
  })
})
