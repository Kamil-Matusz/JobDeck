import type { DragEndEvent } from '@dnd-kit/core'
import { act, screen, waitFor, within } from '@testing-library/react'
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

function column(name: string) {
  return screen.getByRole('region', { name })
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

  it('keeps rejected and withdrawn in a collapsible "Zakończone" section', async () => {
    mockOffers([offer({ id: 1, title: 'Odpadło', status: 'rejected' })], 200)
    renderWithQuery(<Board />)

    const finished = (await screen.findByText(/Zakończone/)).closest('details')!
    expect(finished).not.toHaveAttribute('open')
    expect(within(finished).getByRole('region', { name: 'Odrzucone' })).toHaveTextContent('Odpadło')
    expect(within(finished).getByRole('region', { name: 'Wycofane' })).toBeInTheDocument()
  })
})
