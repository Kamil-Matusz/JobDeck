import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import App from './App'
import { server } from './test/msw'
import { renderWithQuery } from './test/render'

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
})
