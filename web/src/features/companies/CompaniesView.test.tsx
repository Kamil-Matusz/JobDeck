import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { CompanyRead } from '@/api/hooks'
import { Toaster } from '@/components/ui/sonner'
import { server } from '@/test/msw'
import { company } from '@/test/companies'
import { renderWithQuery } from '@/test/render'
import { CompaniesView } from './CompaniesView'

function mockCompanies(initial: CompanyRead[]) {
  const state = { companies: initial }
  server.use(http.get('/api/companies', () => HttpResponse.json(state.companies)))
  return state
}

function renderView() {
  return renderWithQuery(
    <>
      <CompaniesView />
      <Toaster />
    </>,
  )
}

function rowNames() {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)
}

async function openAddDialog() {
  await userEvent.click(await screen.findByRole('button', { name: 'Dodaj firmę' }))
  return screen.findByRole('dialog', { name: 'Nowa firma' })
}

function row(name: string) {
  return screen.getByRole('row', { name: new RegExp(name) })
}

const acme = company({
  id: 1,
  name: 'Acme',
  last_checked_at: '2026-11-20T10:00:00Z',
})
const globex = company({
  id: 2,
  name: 'Globex',
  careers_url: 'https://globex.pl/kariera',
  last_checked_at: null,
})

describe('CompaniesView', () => {
  it('renders companies never-checked first with careers links', async () => {
    mockCompanies([acme, globex])
    renderView()

    await screen.findByText('Globex')
    expect(screen.getByRole('region', { name: 'Firmy do sprawdzenia' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Nazwa firmy')).not.toBeInTheDocument()
    expect(rowNames()).toEqual(['Globex', 'Acme'])
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Firma',
      'Strona kariery',
      'Ostatnio sprawdzone',
      'Oferty',
      'Notatki',
      '',
    ])
    const link = screen.getByRole('link', { name: 'globex.pl/kariera' })
    expect(link).toHaveAttribute('href', 'https://globex.pl/kariera')
    expect(link).toHaveAttribute('target', '_blank')
    expect(within(row('Globex')).getAllByRole('cell')[2]).toHaveTextContent('nigdy')
    expect(within(row('Acme')).getAllByRole('cell')[1]).toHaveTextContent('-')
  })

  it('marks a company checked and moves it down', async () => {
    const state = mockCompanies([acme, globex])
    server.use(
      http.post('/api/companies/2/checked', () => {
        const updated = {
          ...globex,
          last_checked_at: new Date().toISOString(),
        }
        state.companies = [acme, updated]
        return HttpResponse.json(updated)
      }),
    )
    renderView()
    await screen.findByText('Globex')

    await userEvent.click(within(row('Globex')).getByRole('button', { name: 'Oznacz Globex jako sprawdzoną' }))

    await waitFor(() => expect(rowNames()).toEqual(['Acme', 'Globex']))
    expect(within(row('Globex')).getAllByRole('cell')[2]).toHaveTextContent('dzisiaj')
  })

  it('keeps order and shows a toast when marking fails', async () => {
    mockCompanies([acme, globex])
    server.use(http.post('/api/companies/2/checked', () => new HttpResponse(null, { status: 500 })))
    renderView()
    await screen.findByText('Globex')

    await userEvent.click(within(row('Globex')).getByRole('button', { name: 'Oznacz Globex jako sprawdzoną' }))

    expect(await screen.findByText('Nie udało się oznaczyć firmy')).toBeInTheDocument()
    expect(rowNames()).toEqual(['Globex', 'Acme'])
  })

  it('adds a company with careers url and notes', async () => {
    mockCompanies([])
    let body: unknown
    server.use(
      http.post('/api/companies', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(company({ id: 3, name: 'Beta' }), {
          status: 201,
        })
      }),
    )
    renderView()

    const dialog = await openAddDialog()
    await userEvent.type(within(dialog).getByLabelText('Nazwa firmy'), 'Beta')
    await userEvent.type(within(dialog).getByLabelText('Strona kariery'), 'https://beta.pl/praca')
    await userEvent.type(within(dialog).getByLabelText('Notatki'), 'x')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Dodaj firmę' }))

    await waitFor(() =>
      expect(body).toEqual({
        name: 'Beta',
        careers_url: 'https://beta.pl/praca',
        notes: 'x',
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('sends null careers_url when the field is empty', async () => {
    mockCompanies([])
    let body: Record<string, unknown> = {}
    server.use(
      http.post('/api/companies', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(company({ id: 3, name: 'Beta' }), {
          status: 201,
        })
      }),
    )
    renderView()

    const dialog = await openAddDialog()
    await userEvent.type(within(dialog).getByLabelText('Nazwa firmy'), 'Beta')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Dodaj firmę' }))

    await waitFor(() => expect(body.careers_url).toBeNull())
  })

  it('edits a company and can clear its careers url', async () => {
    mockCompanies([acme, globex])
    let body: Record<string, unknown> = {}
    server.use(
      http.patch('/api/companies/2', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...globex, careers_url: null })
      }),
    )
    renderView()
    await screen.findByText('Globex')

    await userEvent.click(within(row('Globex')).getByRole('button', { name: 'Edytuj Globex' }))
    const dialog = await screen.findByRole('dialog')
    const link = within(dialog).getByLabelText('Strona kariery')
    expect(within(dialog).getByLabelText('Nazwa firmy')).toHaveValue('Globex')
    expect(link).toHaveValue('https://globex.pl/kariera')
    await userEvent.clear(link)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Zapisz' }))

    await waitFor(() => expect(body.careers_url).toBeNull())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('blocks delete for a company with offers and explains why on click', async () => {
    const state = mockCompanies([
      company({ id: 1, name: 'Acme', offers_count: 3 }),
      company({ id: 2, name: 'Globex', offers_count: 0 }),
    ])
    server.use(
      http.delete('/api/companies/2', () => {
        state.companies = state.companies.filter((c) => c.id !== 2)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderView()
    await screen.findByText('Globex')

    const blocked = screen.getByRole('button', { name: 'Usuń Acme' })
    expect(blocked).toHaveAttribute('aria-disabled', 'true')
    // No DELETE handler for Acme: MSW fails the test if the click sends a request.
    await userEvent.click(blocked)
    expect(await screen.findByText('Nie można usunąć firmy, która ma oferty')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Usuń Globex' }))

    await waitFor(() => expect(screen.queryByText('Globex')).not.toBeInTheDocument())
  })

  it('shows the blocked toast when delete returns 409', async () => {
    mockCompanies([company({ id: 2, name: 'Globex', offers_count: 0 })])
    server.use(
      http.delete('/api/companies/2', () =>
        HttpResponse.json({ detail: 'company_has_offers' }, { status: 409 }),
      ),
    )
    renderView()
    await screen.findByText('Globex')

    await userEvent.click(screen.getByRole('button', { name: 'Usuń Globex' }))

    expect(await screen.findByText('Nie można usunąć firmy, która ma oferty')).toBeInTheDocument()
  })

  it('shows the generic toast when delete fails', async () => {
    mockCompanies([company({ id: 2, name: 'Globex', offers_count: 0 })])
    server.use(http.delete('/api/companies/2', () => new HttpResponse(null, { status: 500 })))
    renderView()
    await screen.findByText('Globex')

    await userEvent.click(screen.getByRole('button', { name: 'Usuń Globex' }))

    expect(await screen.findByText('Nie udało się usunąć firmy')).toBeInTheDocument()
  })

  it('shows duplicate-name error', async () => {
    mockCompanies([])
    server.use(
      http.post('/api/companies', () =>
        HttpResponse.json({ detail: 'company_exists' }, { status: 409 }),
      ),
    )
    renderView()

    const dialog = await openAddDialog()
    await userEvent.type(within(dialog).getByLabelText('Nazwa firmy'), 'Acme')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Dodaj firmę' }))

    expect(await within(dialog).findByText('Firma o tej nazwie już istnieje')).toBeInTheDocument()
  })
})
