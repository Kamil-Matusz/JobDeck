import { type ChangeEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, isReauthError } from '@/api/client'
import { useDocuments, useSetOfferCv, useUploadDocument } from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'

const MAX_CV_BYTES = 4 * 1024 * 1024

export function CvPicker({ offerId, currentId }: { offerId: number; currentId: number | null }) {
  const { t } = useTranslation()
  const selectId = useId()
  const nameId = useId()
  const [tooLarge, setTooLarge] = useState(false)
  const [pending, setPending] = useState<File | null>(null)
  const [name, setName] = useState('')
  const documents = useDocuments()
  const upload = useUploadDocument()
  const setCv = useSetOfferCv(offerId)
  const busy = upload.isPending || setCv.isPending

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    upload.reset()
    setCv.reset()
    setTooLarge(file.size > MAX_CV_BYTES)
    if (file.size > MAX_CV_BYTES) return
    setPending(file)
    setName(file.name.replace(/\.pdf$/i, ''))
  }

  async function send(file: File) {
    const document = await upload.mutateAsync({ file, name: name.trim() })
    setPending(null)
    await setCv.mutateAsync(document.id)
  }

  function cancel() {
    upload.reset()
    setPending(null)
  }

  function onSelect(value: string) {
    cancel()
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
      {pending ? (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            send(pending).catch(() => {})
          }}
        >
          <label htmlFor={nameId} className="text-sm font-medium text-ink">
            {t('cv.driveName')}
          </label>
          <Input
            id={nameId}
            value={name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              {upload.isPending ? t('cv.uploading') : t('cv.send')}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={cancel}>
              {t('cv.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button asChild variant="outline" size="sm">
            <label className="cursor-pointer has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:pointer-events-none has-disabled:opacity-50">
              {t('cv.upload')}
              <input
                type="file"
                accept="application/pdf"
                className="sr-only"
                disabled={busy}
                onChange={onFile}
              />
            </label>
          </Button>
        </div>
      )}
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
