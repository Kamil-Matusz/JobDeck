import { useEffect, useState } from 'react'
import { apiFetch } from './api/client'

type ApiState = 'checking' | 'ok' | 'down'

export default function App() {
  const [api, setApi] = useState<ApiState>('checking')

  useEffect(() => {
    apiFetch<{ status: string }>('/api/health')
      .then((r) => setApi(r.status === 'ok' ? 'ok' : 'down'))
      .catch(() => setApi('down'))
  }, [])

  return (
    <main className="app">
      <h1>JobDeck</h1>
      <p>Twoje rekrutacje w jednym miejscu.</p>
      <p className={`api api--${api}`}>
        API:{' '}
        {api === 'checking' ? 'sprawdzam…' : api === 'ok' ? 'działa' : 'niedostępne'}
      </p>
    </main>
  )
}
