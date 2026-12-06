import { ExternalLink } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { isReauthError } from '@/api/client'
import {
  type OfferDetail,
  useArchiveOffer,
  useArchiveOfferAndTrashCv,
  useDeleteOffer,
  useOffer,
  useUnarchiveOffer,
  useUpdateOffer,
} from '@/api/hooks'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { CvPicker, ReauthNotice } from '@/features/cv/CvPicker'
import { FINISHED_STATUSES } from '@/lib/status'

type Props = { offerId: number | null; onClose: () => void }

export function OfferDrawer({ offerId, onClose }: Props) {
  return (
    <Sheet open={offerId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        {offerId !== null && <OfferDetails offerId={offerId} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function OfferDetails({ offerId, onClose }: { offerId: number; onClose: () => void }) {
  const { t } = useTranslation()
  const offer = useOffer(offerId)

  if (!offer.data) {
    return (
      <SheetHeader>
        <SheetTitle>{t('offer.title')}</SheetTitle>
        <SheetDescription role={offer.isError ? 'alert' : 'status'}>
          {offer.isError ? t('offer.loadFailed') : t('common.loading')}
        </SheetDescription>
      </SheetHeader>
    )
  }

  const data = offer.data
  return (
    <>
      <SheetHeader>
        <SheetTitle className="font-heading text-2xl font-light">{data.title}</SheetTitle>
        <SheetDescription>{data.company_name}</SheetDescription>
      </SheetHeader>
      <div className="grid gap-8 px-4 pb-8">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="outline">{t(`status.${data.status}`)}</Badge>
          {data.archived_at && <Badge variant="secondary">{t('offer.archived')}</Badge>}
          {data.salary_text && <span className="text-muted-foreground">{data.salary_text}</span>}
          {data.source && <span className="text-muted-foreground">{data.source}</span>}
        </div>
        <Button asChild variant="outline" className="justify-self-start">
          <a href={data.url} target="_blank" rel="noreferrer">
            {t('offer.open')}
            <ExternalLink data-icon="inline-end" aria-hidden />
          </a>
        </Button>
        <NotesField key={data.id} offer={data} />
        <section className="grid gap-3">
          <h3 className="text-sm font-medium text-ink">{t('offer.attachedCv')}</h3>
          {data.cv && (
            <a
              href={data.cv.web_view_link}
              target="_blank"
              rel="noreferrer"
              className="text-sm underline underline-offset-4"
            >
              {data.cv.name}
            </a>
          )}
          <CvPicker offerId={data.id} currentId={data.cv_document_id} />
        </section>
        <History history={data.history} />
        <OfferActions offer={data} onDeleted={onClose} />
      </div>
    </>
  )
}

function OfferActions({ offer, onDeleted }: { offer: OfferDetail; onDeleted: () => void }) {
  const { t } = useTranslation()
  const archive = useArchiveOffer(offer.id)
  const unarchive = useUnarchiveOffer(offer.id)
  const remove = useDeleteOffer(offer.id)
  const [confirming, setConfirming] = useState(false)
  const busy = archive.isPending || unarchive.isPending || remove.isPending

  return (
    <div className="flex flex-wrap gap-3">
      {offer.archived_at ? (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            unarchive.mutate(undefined, { onError: () => toast.error(t('offer.unarchiveFailed')) })
          }
        >
          {t('offer.unarchive')}
        </Button>
      ) : (
        FINISHED_STATUSES.includes(offer.status) &&
        (offer.cv?.offers_count === 1 ? (
          <ArchiveWithCvDialog offerId={offer.id} cvName={offer.cv.name} disabled={busy} />
        ) : (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              archive.mutate(undefined, { onError: () => toast.error(t('offer.archiveFailed')) })
            }
          >
            {t('offer.archive')}
          </Button>
        ))
      )}
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogTrigger asChild>
          <Button variant="destructive" disabled={busy}>
            {t('offer.delete')}
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t('offer.deleteTitle')}</DialogTitle>
            <DialogDescription>{t('offer.deleteDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('offer.deleteCancel')}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: () => {
                    setConfirming(false)
                    onDeleted()
                  },
                  onError: () => toast.error(t('offer.deleteFailed')),
                })
              }
            >
              {t('offer.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

type ArchiveMutation = ReturnType<typeof useArchiveOffer>

function ArchiveWithCvDialog({
  offerId,
  cvName,
  disabled,
}: {
  offerId: number
  cvName: string
  disabled: boolean
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const archive = useArchiveOffer(offerId)
  const archiveAndTrash = useArchiveOfferAndTrashCv(offerId)
  const busy = archive.isPending || archiveAndTrash.isPending

  function run(mutation: ArchiveMutation) {
    archiveAndTrash.reset()
    mutation.mutate(undefined, {
      onSuccess: () => setOpen(false),
      onError: (error) => {
        if (!isReauthError(error)) toast.error(t('offer.archiveFailed'))
      },
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={disabled}>
          {t('offer.archive')}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t('offer.archiveTitle')}</DialogTitle>
          <DialogDescription>{t('offer.archiveDescription', { name: cvName })}</DialogDescription>
        </DialogHeader>
        {archiveAndTrash.error && isReauthError(archiveAndTrash.error) && <ReauthNotice />}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('offer.archiveCancel')}</Button>
          </DialogClose>
          <Button variant="outline" disabled={busy} onClick={() => run(archive)}>
            {t('offer.archive')}
          </Button>
          <Button variant="destructive" disabled={busy} onClick={() => run(archiveAndTrash)}>
            {t('offer.archiveAndTrashCv')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function NotesField({ offer }: { offer: OfferDetail }) {
  const { t } = useTranslation()
  const id = useId()
  const [notes, setNotes] = useState(offer.notes)
  const update = useUpdateOffer(offer.id)
  const saved = useRef(offer.notes)
  const saveRef = useRef(() => {})

  function save() {
    if (notes === saved.current) return
    saved.current = notes
    update.mutate({ notes })
  }

  useEffect(() => {
    saveRef.current = save
  })
  // Closing the sheet with Escape unmounts the textarea without a blur event.
  useEffect(() => () => saveRef.current(), [])

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {t('offer.notes')}
      </label>
      <textarea
        id={id}
        rows={5}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={save}
        className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      />
      {update.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t('offer.notesFailed')}
        </p>
      )}
    </div>
  )
}

function History({ history }: { history: OfferDetail['history'] }) {
  const { t, i18n } = useTranslation()
  const sorted = [...history].sort((a, b) => a.changed_at.localeCompare(b.changed_at))

  return (
    <section className="grid gap-3">
      <h3 className="text-sm font-medium text-ink">{t('offer.history')}</h3>
      <ol aria-label={t('offer.statusHistory')} className="grid gap-3 border-l border-hairline pl-4">
        {sorted.map((change) => (
          <li key={change.changed_at} className="grid gap-0.5">
            <span data-slot="status-change" className="text-sm text-ink">
              {change.from_status
                ? `${t(`status.${change.from_status}`)} → ${t(`status.${change.to_status}`)}`
                : t(`status.${change.to_status}`)}
            </span>
            <time dateTime={change.changed_at} className="text-xs text-muted-foreground">
              {new Date(change.changed_at).toLocaleString(i18n.language, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </time>
          </li>
        ))}
      </ol>
    </section>
  )
}
