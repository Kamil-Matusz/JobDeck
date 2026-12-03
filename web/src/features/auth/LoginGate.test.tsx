import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '@/test/msw'
import { renderWithQuery } from '@/test/render'
import { LoginGate } from './LoginGate'

describe('LoginGate', () => {
  it('shows login button on 401', async () => {
    server.use(
      http.get('/api/auth/me', () =>
        HttpResponse.json({ detail: 'not_authenticated' }, { status: 401 }),
      ),
    )
    renderWithQuery(
      <LoginGate>
        <p>Tajne dane</p>
      </LoginGate>,
    )

    const login = await screen.findByRole('link', { name: 'Zaloguj przez Google' })
    expect(login).toHaveAttribute('href', '/api/auth/login')
    expect(screen.queryByText('Tajne dane')).not.toBeInTheDocument()
  })

  it('renders children when logged in', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.json({ email: 'ja@example.com' })))
    renderWithQuery(
      <LoginGate>
        <p>Tajne dane</p>
      </LoginGate>,
    )

    expect(await screen.findByText('Tajne dane')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Zaloguj przez Google' })).not.toBeInTheDocument()
  })

  it('offers a retry when the API is unreachable', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.error()))
    renderWithQuery(
      <LoginGate>
        <p>Tajne dane</p>
      </LoginGate>,
    )

    expect(await screen.findByRole('button', { name: 'Spróbuj ponownie' })).toBeInTheDocument()
    expect(screen.queryByText('Tajne dane')).not.toBeInTheDocument()
  })
})
