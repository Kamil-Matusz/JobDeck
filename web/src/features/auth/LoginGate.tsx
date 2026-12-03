import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/client'
import { useMe } from '@/api/hooks'
import { LanguageSwitch } from '@/components/LanguageSwitch'
import { Wordmark } from '@/components/Wordmark'
import { Button } from '@/components/ui/button'

export function LoginGate({ children }: { children: ReactNode }) {
  const me = useMe()

  if (me.isPending) return <Loading />
  if (me.error instanceof ApiError && me.error.status === 401) return <LoginScreen />
  if (me.isError) return <ApiDown retrying={me.isFetching} onRetry={() => me.refetch()} />
  return children
}

function Page({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col bg-canvas">
      <header className="flex items-center justify-between gap-4 px-6 py-6 sm:px-10">
        <Wordmark />
        <LanguageSwitch />
      </header>
      <section className="flex flex-1 items-center px-6 pb-16 sm:px-10">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </section>
    </main>
  )
}

function Loading() {
  const { t } = useTranslation()
  return (
    <Page>
      <p role="status" className="text-sm text-muted-foreground">
        {t('common.loading')}
      </p>
    </Page>
  )
}

function LoginScreen() {
  const { t } = useTranslation()
  return (
    <Page>
      <div className="grid items-center gap-16 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="eyebrow text-ink">{t('auth.eyebrow')}</p>
          <h1 className="mt-6 font-heading text-5xl leading-[1.05] font-light text-ink sm:text-7xl xl:text-[88px]">
            {t('auth.headline')} <em className="font-light">{t('auth.headlineEmphasis')}</em>
          </h1>
          <p className="mt-6 max-w-md font-heading text-xl leading-snug font-extralight text-stone sm:text-2xl">
            {t('auth.lead')}
          </p>
          <Button asChild size="lg" className="mt-10">
            <a href="/api/auth/login">
              {t('auth.login')}
              <ArrowRight data-icon="inline-end" aria-hidden />
            </a>
          </Button>
          <p className="mt-6 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            {t('auth.privacy')}
          </p>
        </div>
        <DeckIllustration />
      </div>
    </Page>
  )
}

function DeckIllustration() {
  const { t } = useTranslation()
  return (
    <div aria-hidden className="relative mx-auto hidden h-[19rem] w-full max-w-sm lg:block">
      <div className="absolute inset-x-8 top-0 h-56 rotate-3 rounded-2xl bg-sage-pale px-6 py-4">
        <p className="eyebrow text-forest">{t('status.hr_interview')}</p>
      </div>
      <div className="absolute inset-x-4 top-10 h-56 -rotate-2 rounded-2xl bg-gold-pale px-6 py-4">
        <p className="eyebrow text-gold-deep">{t('status.applied')}</p>
      </div>
      <div className="absolute inset-x-0 top-20 h-56 rounded-2xl border border-hairline bg-card p-6 shadow-float">
        <p className="eyebrow text-clay">{t('status.offer')}</p>
        <p className="mt-5 text-xl text-ink">Frontend Developer</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('auth.sampleCompany')}</p>
        <div className="mt-8 border-t border-hairline pt-4 text-[13px] text-muted-foreground">
          CV: frontend-2026.pdf
        </div>
      </div>
    </div>
  )
}

function ApiDown({ retrying, onRetry }: { retrying: boolean; onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <Page>
      <div className="max-w-xl">
        <p className="eyebrow text-ink">{t('auth.offlineEyebrow')}</p>
        <h1 className="mt-6 font-heading text-4xl leading-tight font-light text-ink sm:text-5xl">
          {t('auth.offlineTitle')}
        </h1>
        <p className="mt-4 text-muted-foreground">{t('auth.offlineHint')}</p>
        <Button variant="secondary" className="mt-8" disabled={retrying} onClick={onRetry}>
          {t('auth.retry')}
        </Button>
      </div>
    </Page>
  )
}
