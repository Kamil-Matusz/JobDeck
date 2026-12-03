import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { CompanyRead } from '@/api/hooks'
import { server } from '@/test/msw'
import { renderWithQuery } from '@/test/render'
import { OfferForm } from './OfferForm'

function company(id: number, name: string): CompanyRead {
  return { id, name, careers_url: null, notes: '', created_at: '2026-12-01T10:00:00Z', offers_count: 0 }
}

function mockCompanies(initial: CompanyRead[]) {
  const companies = [...initial]
  server.use(
    http.get('/api/companies', () => HttpResponse.json(companies)),
    http.post('/api/companies', async ({ request }) => {
      const body = (await request.json()) as { name: string }
      const created = company(companies.length + 1, body.name)
      companies.push(created)
      return HttpResponse.json(created, { status: 201 })
    }),
  )
}

function captureOfferPost() {
  const sent: unknown[] = []
  server.use(
    http.post('/api/offers', async ({ request }) => {
      sent.push(await request.json())
      return HttpResponse.json({ id: 10 }, { status: 201 })
    }),
  )
  return sent
}

async function fillOffer(title: string, url: string) {
  await userEvent.type(screen.getByLabelText('Stanowisko'), title)
  await userEvent.type(screen.getByLabelText('Link do oferty'), url)
  await userEvent.click(screen.getByRole('button', { name: 'Dodaj ofertę' }))
}

describe('OfferForm', () => {
  it('sends the chosen company, title and url', async () => {
    mockCompanies([company(1, 'Acme'), company(2, 'Globex')])
    const sent = captureOfferPost()
    renderWithQuery(<OfferForm />)

    await userEvent.selectOptions(
      await screen.findByLabelText('Firma'),
      await screen.findByRole('option', { name: 'Globex' }),
    )
    await fillOffer('Frontend Developer', 'https://globex.pl/praca/1')

    await expect.poll(() => sent).toEqual([
      expect.objectContaining({ company_id: 2, title: 'Frontend Developer', url: 'https://globex.pl/praca/1' }),
    ])
  })

  it('creates a new company inline and uses it for the offer', async () => {
    mockCompanies([company(1, 'Acme')])
    const sent = captureOfferPost()
    renderWithQuery(<OfferForm />)

    await userEvent.selectOptions(
      await screen.findByLabelText('Firma'),
      await screen.findByRole('option', { name: '+ Nowa firma' }),
    )
    await userEvent.type(screen.getByLabelText('Nazwa firmy'), 'Żabka Polska')
    await userEvent.click(screen.getByRole('button', { name: 'Dodaj firmę' }))

    expect(await screen.findByRole('option', { name: 'Żabka Polska', selected: true })).toBeInTheDocument()
    await fillOffer('Analityk', 'https://zabka.pl/kariera/2')

    await expect.poll(() => sent).toEqual([
      expect.objectContaining({ company_id: 2, title: 'Analityk', url: 'https://zabka.pl/kariera/2' }),
    ])
  })

  it('links to the existing offer when the url is already on the list', async () => {
    mockCompanies([company(1, 'Acme')])
    server.use(
      http.post('/api/offers', () =>
        HttpResponse.json({ detail: 'offer_exists', existing_offer_id: 7 }, { status: 409 }),
      ),
    )
    renderWithQuery(<OfferForm />)

    await userEvent.selectOptions(
      await screen.findByLabelText('Firma'),
      await screen.findByRole('option', { name: 'Acme' }),
    )
    await fillOffer('Backend Developer', 'https://acme.pl/praca/7')

    expect(await screen.findByText('Ta oferta już jest na liście')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pokaż ofertę' })).toHaveAttribute('href', '?offer=7')
  })

  it('opens the existing offer in place instead of reloading the page', async () => {
    mockCompanies([company(1, 'Acme')])
    server.use(
      http.post('/api/offers', () =>
        HttpResponse.json({ detail: 'offer_exists', existing_offer_id: 7 }, { status: 409 }),
      ),
    )
    const onOpenOffer = vi.fn()
    renderWithQuery(<OfferForm onOpenOffer={onOpenOffer} />)

    await userEvent.selectOptions(
      await screen.findByLabelText('Firma'),
      await screen.findByRole('option', { name: 'Acme' }),
    )
    await fillOffer('Backend Developer', 'https://acme.pl/praca/7')
    await userEvent.click(await screen.findByRole('link', { name: 'Pokaż ofertę' }))

    expect(onOpenOffer).toHaveBeenCalledWith(7)
    expect(window.location.search).toBe('')
  })
})
