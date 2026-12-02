import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

afterEach(() => vi.restoreAllMocks())

describe('App', () => {
  it('shows API as working when /api/health responds ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: 'ok' }), { status: 200 }),
    )
    render(<App />)
    expect(screen.getByRole('heading', { name: 'JobDeck' })).toBeInTheDocument()
    expect(await screen.findByText(/działa/)).toBeInTheDocument()
  })

  it('shows API as unavailable when the request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'))
    render(<App />)
    expect(await screen.findByText(/niedostępne/)).toBeInTheDocument()
  })
})
