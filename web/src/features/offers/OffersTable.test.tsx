import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '@/test/msw'
import { offer } from '@/test/offers'
import { renderWithQuery } from '@/test/render'
import { OffersTable } from './OffersTable'

const OFFERS = [
  offer({
    id: 1,
    status: 'applied',
    source: 'LinkedIn',
    applied_at: '2026-11-20T10:00:00Z',
  }),
  offer({ id: 2, company_name: 'Globex', title: 'Data Engineer', status: 'saved' }),
]

describe('OffersTable', () => {
  it('renders company, title, Polish status, source and applied date', async () => {
    server.use(http.get('/api/offers', () => HttpResponse.json(OFFERS)))
    renderWithQuery(<OffersTable />)

    const table = await screen.findByRole('table')
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((th) => th.textContent)
    expect(headers).toEqual(['Firma', 'Stanowisko', 'Status', 'Źródło', 'Wysłano'])

    const row = (await within(table).findByText('Frontend Developer')).closest('tr')!
    const cells = within(row)
      .getAllByRole('cell')
      .map((td) => td.textContent)
    expect(cells).toEqual(['Acme', 'Frontend Developer', 'Wysłane', 'LinkedIn', '20.11.2026'])
  })

  it('filters by status through the query string', async () => {
    const searches: string[] = []
    server.use(
      http.get('/api/offers', ({ request }) => {
        const status = new URL(request.url).searchParams.get('status')
        searches.push(new URL(request.url).search)
        return HttpResponse.json(status ? OFFERS.filter((o) => o.status === status) : OFFERS)
      }),
    )
    renderWithQuery(<OffersTable />)
    expect(await screen.findByText('Data Engineer')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Wysłane')

    await expect.poll(() => searches.at(-1)).toBe('?status=applied')
    await expect.poll(() => screen.queryByText('Data Engineer')).toBeNull()
    expect(screen.getByText('Frontend Developer')).toBeInTheDocument()
  })

  describe('archived offers', () => {
    const ARCHIVED = offer({
      id: 3,
      title: 'Stara oferta',
      status: 'rejected',
      archived_at: '2026-12-01T10:00:00Z',
    })

    function mockWithArchived(searches: string[]) {
      server.use(
        http.get('/api/offers', ({ request }) => {
          const params = new URL(request.url).searchParams
          searches.push(new URL(request.url).search)
          const status = params.get('status')
          const all = params.get('include_archived') === 'true' ? [...OFFERS, ARCHIVED] : OFFERS
          return HttpResponse.json(status ? all.filter((o) => o.status === status) : all)
        }),
      )
    }

    it('hides archived by default', async () => {
      const searches: string[] = []
      mockWithArchived(searches)
      renderWithQuery(<OffersTable />)
      await screen.findByText('Data Engineer')

      expect(searches).toEqual([''])
      expect(screen.queryByText('Stara oferta')).not.toBeInTheDocument()
    })

    it('shows archived when toggled', async () => {
      const searches: string[] = []
      mockWithArchived(searches)
      renderWithQuery(<OffersTable />)
      await screen.findByText('Data Engineer')

      await userEvent.click(screen.getByLabelText('Pokaż zarchiwizowane'))

      await expect.poll(() => searches.at(-1)).toBe('?include_archived=true')
      const archivedRow = (await screen.findByText('Stara oferta')).closest('tr')!
      expect(within(archivedRow).getByText('Zarchiwizowana')).toBeInTheDocument()
      const activeRow = screen.getByText('Data Engineer').closest('tr')!
      expect(within(activeRow).queryByText('Zarchiwizowana')).not.toBeInTheDocument()
    })

    it('combines status filter with archived', async () => {
      const searches: string[] = []
      mockWithArchived(searches)
      renderWithQuery(<OffersTable />)
      await screen.findByText('Data Engineer')

      await userEvent.selectOptions(screen.getByLabelText('Status'), 'Odrzucone')
      await userEvent.click(screen.getByLabelText('Pokaż zarchiwizowane'))

      await expect.poll(() => searches.at(-1)).toBe('?status=rejected&include_archived=true')
      expect(await screen.findByText('Stara oferta')).toBeInTheDocument()
    })
  })
})
