import { useLogout, useMe } from '@/api/hooks'
import { Wordmark } from '@/components/Wordmark'
import { Button } from '@/components/ui/button'
import { LoginGate } from '@/features/auth/LoginGate'

export default function App() {
  return (
    <LoginGate>
      <AppShell />
    </LoginGate>
  )
}

function AppShell() {
  const { data: me } = useMe()
  const logout = useLogout()

  return (
    <div className="min-h-svh bg-canvas">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-6 sm:px-10">
        <Wordmark />
        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-muted-foreground sm:inline">{me?.email}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={logout.isPending}
            onClick={() => logout.mutate()}
          >
            Wyloguj
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 pt-10 pb-20 sm:px-10">
        <p className="eyebrow text-ink">Pulpit</p>
        <h1 className="mt-4 font-heading text-5xl leading-[1.1] font-light text-ink sm:text-6xl">
          Twoje rekrutacje
        </h1>
        <div className="mt-12 rounded-2xl border border-hairline bg-card p-8 sm:p-10">
          <p className="text-lg text-ink">Tu pojawią się Twoje oferty.</p>
          <p className="mt-2 text-muted-foreground">Tablica i tabela ofert są w przygotowaniu.</p>
        </div>
      </main>
    </div>
  )
}
