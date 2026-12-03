import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { LANGUAGES } from '@/i18n'

export function LanguageSwitch() {
  const { t, i18n } = useTranslation()

  return (
    <div className="flex gap-1" role="group" aria-label={t('common.language')}>
      {LANGUAGES.map((lng) => (
        <Button
          key={lng}
          variant="ghost"
          size="sm"
          lang={lng}
          aria-pressed={i18n.resolvedLanguage === lng}
          onClick={() => i18n.changeLanguage(lng)}
          className="uppercase aria-pressed:text-ink aria-[pressed=false]:text-muted-foreground"
        >
          {lng}
        </Button>
      ))}
    </div>
  )
}
