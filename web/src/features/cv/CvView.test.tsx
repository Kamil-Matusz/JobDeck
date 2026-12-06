import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { DocumentRead } from '@/api/hooks'
import { Toaster } from '@/components/ui/sonner'
import { server } from '@/test/msw'
import { renderWithQuery } from '@/test/render'
import { CvView } from './CvView'

function doc(id: number, name: string, offersCount = 0): DocumentRead {
  return {
    id,
    name,
    web_view_link: `https://drive.google.com/file/d/${id}/view`,
    created_at: '2026-11-01T10:00:00Z',
    offers_count: offersCount,
  }
}

function mockDocuments(initial: DocumentRead[]) {
  const state = { documents: initial }
  server.use(http.get('/api/documents', () => HttpResponse.json(state.documents)))
  return state
}

function renderView() {
  return renderWithQuery(
    <>
      <CvView />
      <Toaster />
    </>,
  )
}

function row(name: string) {
  return screen.getByRole('row', { name: new RegExp(name) })
}

describe('CvView', () => {
  it('lists CVs with Drive links and offer counts', async () => {
    mockDocuments([doc(1, 'CV Backend.pdf', 2), doc(2, 'CV Frontend.pdf')])
    renderView()

    const link = await screen.findByRole('link', { name: 'CV Backend.pdf' })
    expect(link).toHaveAttribute('href', 'https://drive.google.com/file/d/1/view')
    expect(link).toHaveAttribute('target', '_blank')
    expect(within(row('CV Backend.pdf')).getAllByRole('cell')[2]).toHaveTextContent('2')
  })

  it('shows an empty state', async () => {
    mockDocuments([])
    renderView()

    expect(await screen.findByText('Nie masz jeszcze żadnych CV')).toBeInTheDocument()
  })

  it('deletes an unused CV after confirmation', async () => {
    const state = mockDocuments([doc(1, 'CV Backend.pdf'), doc(2, 'CV Frontend.pdf')])
    const deleted: string[] = []
    server.use(
      http.delete('/api/documents/:id', ({ params }) => {
        deleted.push(String(params.id))
        state.documents = state.documents.filter((d) => String(d.id) !== params.id)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderView()
    await screen.findByText('CV Frontend.pdf')

    await userEvent.click(screen.getByRole('button', { name: 'Usuń CV Frontend.pdf' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('kosza')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Usuń' }))

    await waitFor(() => expect(screen.queryByText('CV Frontend.pdf')).not.toBeInTheDocument())
    expect(deleted).toEqual(['2'])
    expect(screen.getByText('CV Backend.pdf')).toBeInTheDocument()
  })

  it('does not delete a CV attached to offers', async () => {
    mockDocuments([doc(1, 'CV Backend.pdf', 1)])
    let called = false
    server.use(
      http.delete('/api/documents/:id', () => {
        called = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderView()
    await screen.findByText('CV Backend.pdf')

    await userEvent.click(screen.getByRole('button', { name: 'Usuń CV Backend.pdf' }))

    expect(await screen.findByText('Nie można usunąć CV przypiętego do ofert')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(called).toBe(false)
  })

  it('offers to reconnect Google when Drive access expired', async () => {
    mockDocuments([doc(1, 'CV Backend.pdf')])
    server.use(
      http.delete('/api/documents/1', () =>
        HttpResponse.json({ detail: 'google_reauth_required' }, { status: 401 }),
      ),
    )
    renderView()
    await screen.findByText('CV Backend.pdf')

    await userEvent.click(screen.getByRole('button', { name: 'Usuń CV Backend.pdf' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Usuń' }))

    expect(await screen.findByText('Dostęp do Dysku Google wygasł.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Połącz ponownie z Google' })).toHaveAttribute(
      'href',
      '/api/auth/login',
    )
    expect(screen.getByText('CV Backend.pdf')).toBeInTheDocument()
  })
})
