import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { server } from './test/msw'
import { offer } from './test/offers'
import { renderWithQuery } from './test/render'

function mockSignedInWithOffer() {
  const card = offer({ id: 1, title: 'Frontend Developer' })
  server.use(
    http.get('/api/auth/me', () => HttpResponse.json({ email: 'ja@example.com' })),
    http.get('/api/offers', () => HttpResponse.json([card])),
    http.get('/api/offers/1', () => HttpResponse.json({ ...card, history: [], cv: null })),
    http.get('/api/documents', () => HttpResponse.json([])),
  )
  return card
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('App', () => {
  it('shows the signed-in user and returns to login after logout', async () => {
    let loggedIn = true
    server.use(
      http.get('/api/auth/me', () =>
        loggedIn
          ? HttpResponse.json({ email: 'ja@example.com' })
          : HttpResponse.json({ detail: 'not_authenticated' }, { status: 401 }),
      ),
      http.post('/api/auth/logout', () => {
        loggedIn = false
        return new HttpResponse(null, { status: 204 })
      }),
      http.get('/api/offers', () => HttpResponse.json([])),
    )
    renderWithQuery(<App />)

    expect(await screen.findByText('ja@example.com')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Wyloguj' }))

    expect(await screen.findByRole('link', { name: 'Zaloguj przez Google' })).toBeInTheDocument()
  })

  it('goes back to the login screen when the session expires mid-use', async () => {
    let session = true
    server.use(
      http.get('/api/auth/me', () =>
        session
          ? HttpResponse.json({ email: 'ja@example.com' })
          : HttpResponse.json({ detail: 'not_authenticated' }, { status: 401 }),
      ),
      http.get('/api/offers', () => {
        session = false
        return HttpResponse.json({ detail: 'not_authenticated' }, { status: 401 })
      }),
    )
    renderWithQuery(<App />)

    expect(await screen.findByRole('link', { name: 'Zaloguj przez Google' })).toBeInTheDocument()
  })

  it('opens offer details from a board card and keeps the offer in the URL', async () => {
    const card = mockSignedInWithOffer()
    renderWithQuery(<App />)

    await userEvent.click(await screen.findByText('Frontend Developer'))

    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByRole('link', { name: /Otwórz ofertę/ })).toHaveAttribute(
      'href',
      card.url,
    )
    expect(window.location.search).toBe('?offer=1')
  })

  it('opens offer details when the page is loaded with ?offer=1', async () => {
    mockSignedInWithOffer()
    window.history.replaceState(null, '', '/?offer=1')
    renderWithQuery(<App />)

    const drawer = await screen.findByRole('dialog')
    expect(await within(drawer).findByRole('link', { name: /Otwórz ofertę/ })).toBeInTheDocument()
  })

  it('switches the UI to English and remembers the choice', async () => {
    mockSignedInWithOffer()
    renderWithQuery(<App />)
    await screen.findByText('Frontend Developer')

    await userEvent.click(screen.getByRole('button', { name: 'en' }))

    expect(screen.getByRole('heading', { name: 'Your applications' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Saved' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'en' })).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement.lang).toBe('en')
    expect(localStorage.getItem('i18nextLng')).toBe('en')
  })

  it('closes offer details on browser back', async () => {
    mockSignedInWithOffer()
    renderWithQuery(<App />)
    await userEvent.click(await screen.findByText('Frontend Developer'))
    await screen.findByRole('dialog')

    window.history.back()

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.location.search).toBe('')
  })

  it('opens the companies view from the view toggle', async () => {
    mockSignedInWithOffer()
    server.use(http.get('/api/companies', () => HttpResponse.json([])))
    renderWithQuery(<App />)
    await screen.findByText('Frontend Developer')

    const group = screen.getByRole('group', { name: 'Widok' })
    await userEvent.click(within(group).getByRole('button', { name: 'Firmy' }))

    expect(
      await screen.findByRole('columnheader', { name: 'Ostatnio sprawdzone' }),
    ).toBeInTheDocument()
    expect(within(group).getByRole('button', { name: 'Firmy' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})
