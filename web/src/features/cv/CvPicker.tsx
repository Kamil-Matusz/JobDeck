import { type ChangeEvent, useId, useState } from 'react'
import { ApiError } from '@/api/client'
import { useDocuments, useSetOfferCv, useUploadDocument } from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'

const MAX_CV_BYTES = 4 * 1024 * 1024

export function CvPicker({ offerId, currentId }: { offerId: number; currentId: number | null }) {
  const selectId = useId()
  const uploadId = useId()
  const [tooLarge, setTooLarge] = useState(false)
  const documents = useDocuments()
  const upload = useUploadDocument()
  const setCv = useSetOfferCv(offerId)
  const busy = upload.isPending || setCv.isPending

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setTooLarge(file.size > MAX_CV_BYTES)
    if (file.size > MAX_CV_BYTES) return
    const document = await upload.mutateAsync(file)
    await setCv.mutateAsync(document.id)
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <label htmlFor={selectId} className="text-sm font-medium text-ink">
          CV
        </label>
        <NativeSelect
          id={selectId}
          value={currentId ?? ''}
          disabled={busy}
          onChange={(e) => setCv.mutate(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">Brak CV</option>
          {documents.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div>
        <Button asChild variant="outline" size="sm" disabled={busy}>
          <label htmlFor={uploadId} className="cursor-pointer">
            {upload.isPending ? 'Wgrywanie…' : 'Wgraj nowe CV'}
          </label>
        </Button>
        <input
          id={uploadId}
          type="file"
          accept="application/pdf"
          className="sr-only"
          disabled={busy}
          onChange={(e) => onFile(e).catch(() => {})}
        />
      </div>
      {tooLarge && (
        <p role="alert" className="text-sm text-destructive">
          Maks. 4 MB
        </p>
      )}
      <CvError error={upload.error ?? setCv.error} />
    </div>
  )
}

function CvError({ error }: { error: Error | null }) {
  if (!error) return null
  if (error instanceof ApiError && error.detail === 'google_reauth_required') {
    return (
      <div role="alert" className="grid justify-items-start gap-2 text-sm text-ink">
        <p>Dostęp do Dysku Google wygasł.</p>
        <Button asChild size="sm">
          <a href="/api/auth/login">Połącz ponownie z Google</a>
        </Button>
      </div>
    )
  }
  const message =
    error instanceof ApiError && error.status === 415 ? 'Tylko pliki PDF' : 'Nie udało się zapisać CV'
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  )
}
