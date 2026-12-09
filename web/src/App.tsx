import { Building2, FileText, SquareKanban, Table2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLogout, useMe } from '@/api/hooks'
import { LanguageSwitch } from '@/components/LanguageSwitch'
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
import { CompaniesView } from '@/features/companies/CompaniesView'
import { CvView } from '@/features/cv/CvView'
import { Board } from '@/features/board/Board'
import { OfferDrawer } from '@/features/offers/OfferDrawer'
import { OfferForm } from '@/features/offers/OfferForm'
import { OffersTable } from '@/features/offers/OffersTable'
import { cn } from '@/lib/utils'

export default function App() {
  return (
    <LoginGate>
      <AppShell />
    </LoginGate>
  )
}

function readOfferParam() {
  const id = Number(new URLSearchParams(window.location.search).get('offer'))
  return Number.isInteger(id) && id > 0 ? id : null
}

// Opening pushes a history entry so the back button/gesture closes the drawer.
function useOfferParam() {
  const [offerId, setOfferId] = useState(readOfferParam)

  useEffect(() => {
    const sync = () => setOfferId(readOfferParam())
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  function openOffer(id: number | null) {
    if (id === null && window.history.state?.offer) return window.history.back()
    const url = new URL(window.location.href)
    if (id === null) {
      url.searchParams.delete('offer')
      window.history.replaceState(null, '', url)
    } else {
      url.searchParams.set('offer', String(id))
      window.history.pushState({ offer: id }, '', url)
    }
    setOfferId(id)
  }

  return [offerId, openOffer] as const
}

type View = 'board' | 'table' | 'companies' | 'cv'

const VIEWS = [
  { id: 'board', icon: SquareKanban },
  { id: 'table', icon: Table2 },
  { id: 'companies', icon: Building2 },
  { id: 'cv', icon: FileText },
] as const satisfies readonly { id: View; icon: unknown }[]

function AppShell() {
  const { t } = useTranslation()
  const { data: me } = useMe()
  const [view, setView] = useState<View>('board')
  const [offerId, openOffer] = useOfferParam()
  const logout = useLogout()

  return (
    <div className="min-h-svh bg-canvas">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-6 sm:px-10">
        <Wordmark />
        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-muted-foreground sm:inline">{me?.email}</span>
          <LanguageSwitch />
          <Button
            variant="outline"
            size="sm"
            disabled={logout.isPending}
            onClick={() => logout.mutate()}
          >
            {t('shell.logout')}
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 pt-10 pb-20 sm:px-10">
        <p className="eyebrow text-ink">{t('shell.eyebrow')}</p>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
          <h1 className="font-heading text-5xl leading-[1.1] font-light text-ink sm:text-6xl">
            {t('shell.title')}
          </h1>
          <NewOfferDialog onOpenOffer={openOffer} />
        </div>
        <div
          className="mt-10 flex gap-4 overflow-x-auto [scrollbar-width:none] sm:gap-6 shadow-[inset_0_-1px_0_var(--color-hairline)]"
          role="group"
          aria-label={t('shell.view')}
        >
          {VIEWS.map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-t-sm border-b-2 px-1 pb-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                view === id
                  ? 'border-primary text-ink'
                  : 'border-transparent text-muted-foreground hover:border-hairline hover:text-ink',
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(`shell.${id}`)}
            </button>
          ))}
        </div>
        <div className="mt-6">
          {view === 'board' && <Board onOpenOffer={openOffer} />}
          {view === 'companies' && <CompaniesView />}
          {view === 'cv' && <CvView />}
          {view === 'table' && (
            <div className="rounded-2xl border border-hairline bg-card p-6 sm:p-8">
              <OffersTable onOpenOffer={openOffer} />
            </div>
          )}
        </div>
      </main>
      <OfferDrawer offerId={offerId} onClose={() => openOffer(null)} />
    </div>
  )
}

function NewOfferDialog({ onOpenOffer }: { onOpenOffer: (id: number) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>{t('shell.addOffer')}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('shell.newOffer')}</DialogTitle>
        </DialogHeader>
        <OfferForm
          onCreated={() => setOpen(false)}
          onOpenOffer={(id) => {
            setOpen(false)
            onOpenOffer(id)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
