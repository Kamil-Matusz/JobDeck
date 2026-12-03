import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { OfferRead } from '@/api/hooks'
import { server } from '@/test/msw'
import { renderWithQuery } from '@/test/render'
import { OffersTable } from './OffersTable'

function offer(overrides: Partial<OfferRead>): OfferRead {
  return {
    id: 1,
    company_id: 1,
    company_name: 'Acme',
    title: 'Frontend Developer',
    url: 'https://acme.pl/praca/1',
    salary_text: null,
    work_mode: null,
    source: null,
    status: 'saved',
    applied_at: null,
    notes: '',
    cv_document_id: null,
    created_at: '2026-11-01T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    ...overrides,
  }
}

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
})
