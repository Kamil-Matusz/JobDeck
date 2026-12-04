import { type ChangeEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, isReauthError } from '@/api/client'
import { useDocuments, useSetOfferCv, useUploadDocument } from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'

const MAX_CV_BYTES = 4 * 1024 * 1024

export function CvPicker({ offerId, currentId }: { offerId: number; currentId: number | null }) {
  const { t } = useTranslation()
  const selectId = useId()
  const [tooLarge, setTooLarge] = useState(false)
  const documents = useDocuments()
  const upload = useUploadDocument()
  const setCv = useSetOfferCv(offerId)
  const busy = upload.isPending || setCv.isPending

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setCv.reset()
    setTooLarge(file.size > MAX_CV_BYTES)
    if (file.size > MAX_CV_BYTES) return
    const document = await upload.mutateAsync(file)
    await setCv.mutateAsync(document.id)
  }

  function onSelect(value: string) {
    upload.reset()
    setTooLarge(false)
    setCv.mutate(value ? Number(value) : null)
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <label htmlFor={selectId} className="text-sm font-medium text-ink">
          {t('cv.label')}
        </label>
        <NativeSelect
          id={selectId}
          value={currentId ?? ''}
          disabled={busy}
          onChange={(e) => onSelect(e.target.value)}
        >
          <option value="">{t('cv.none')}</option>
          {documents.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Button asChild variant="outline" size="sm">
          <label className="cursor-pointer has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:pointer-events-none has-disabled:opacity-50">
            {upload.isPending ? t('cv.uploading') : t('cv.upload')}
            <input
              type="file"
              accept="application/pdf"
              className="sr-only"
              disabled={busy}
              onChange={(e) => onFile(e).catch(() => {})}
            />
          </label>
        </Button>
      </div>
      {tooLarge && (
        <p role="alert" className="text-sm text-destructive">
          {t('cv.tooLarge')}
        </p>
      )}
      <CvError error={upload.error ?? setCv.error} />
    </div>
  )
}

export function ReauthNotice() {
  const { t } = useTranslation()
  return (
    <div role="alert" className="grid justify-items-start gap-2 text-sm text-ink">
      <p>{t('cv.reauth')}</p>
      <Button asChild size="sm">
        <a href="/api/auth/login">{t('cv.reconnect')}</a>
      </Button>
    </div>
  )
}

function CvError({ error }: { error: Error | null }) {
  const { t } = useTranslation()
  if (!error) return null
  if (isReauthError(error)) return <ReauthNotice />
  const message =
    error instanceof ApiError && error.status === 415 ? t('cv.pdfOnly') : t('cv.saveFailed')
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  )
}
