import { useState } from 'react'
import { useLogout, useMe } from '@/api/hooks'
import { Wordmark } from '@/components/Wordmark'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { LoginGate } from '@/features/auth/LoginGate'
import { Board } from '@/features/board/Board'
import { OfferForm } from '@/features/offers/OfferForm'
import { OffersTable } from '@/features/offers/OffersTable'

export default function App() {
  return (
    <LoginGate>
      <AppShell />
    </LoginGate>
  )
}

type View = 'board' | 'table'

function AppShell() {
  const { data: me } = useMe()
  const [view, setView] = useState<View>('board')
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
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
          <h1 className="font-heading text-5xl leading-[1.1] font-light text-ink sm:text-6xl">
            Twoje rekrutacje
          </h1>
          <NewOfferDialog />
        </div>
        <div className="mt-10 flex gap-2" role="group" aria-label="Widok">
          <Button
            variant={view === 'board' ? 'default' : 'outline'}
            size="sm"
            aria-pressed={view === 'board'}
            onClick={() => setView('board')}
          >
            Tablica
          </Button>
          <Button
            variant={view === 'table' ? 'default' : 'outline'}
            size="sm"
            aria-pressed={view === 'table'}
            onClick={() => setView('table')}
          >
            Tabela
          </Button>
        </div>
        <div className="mt-6">
          {view === 'board' ? (
            <Board />
          ) : (
            <div className="rounded-2xl border border-hairline bg-card p-6 sm:p-8">
              <OffersTable />
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

function NewOfferDialog() {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Dodaj ofertę</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nowa oferta</DialogTitle>
        </DialogHeader>
        <OfferForm onCreated={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
