import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { type DocumentRead, useDeleteDocument, useDocuments } from '@/api/hooks'
import { ApiError, isReauthError } from '@/api/client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ReauthNotice } from './CvPicker'

function CvRow({ document, onDelete }: { document: DocumentRead; onDelete: () => void }) {
  const { t, i18n } = useTranslation()
  const inUse = document.offers_count > 0

  function remove() {
    if (inUse) {
      toast.error(t('cv.deleteBlocked'))
      return
    }
    onDelete()
  }

  return (
    <TableRow>
      <TableCell className="font-medium text-ink max-sm:w-full">
        <a
          href={document.web_view_link}
          target="_blank"
          rel="noopener noreferrer"
          className="underline-offset-4 hover:underline"
        >
          {document.name}
        </a>
      </TableCell>
      <TableCell data-label={t('cv.colAdded')} className="max-sm:text-muted-foreground">
        {new Date(document.created_at).toLocaleDateString(i18n.language)}
      </TableCell>
      <TableCell data-label={t('cv.colOffers')} className="max-sm:text-muted-foreground">
        {document.offers_count}
      </TableCell>
      <TableCell className="max-sm:mt-2 max-sm:w-full">
        {/* aria-disabled instead of disabled, so touch and keyboard users can still learn why. */}
        <Button
          size="sm"
          variant="outline"
          aria-disabled={inUse}
          title={inUse ? t('cv.deleteBlocked') : undefined}
          className="aria-disabled:opacity-50"
          aria-label={t('cv.deleteLabel', { name: document.name })}
          onClick={remove}
        >
          {t('cv.delete')}
        </Button>
      </TableCell>
    </TableRow>
  )
}

function DeleteDialog({ document, onClose }: { document: DocumentRead | null; onClose: () => void }) {
  const { t } = useTranslation()
  const remove = useDeleteDocument()

  function close() {
    remove.reset()
    onClose()
  }

  function confirm(id: number) {
    remove.mutate(id, {
      onSuccess: close,
      onError: (error) => {
        if (isReauthError(error)) return
        toast.error(
          error instanceof ApiError && error.status === 409
            ? t('cv.deleteBlocked')
            : t('cv.deleteFailed'),
        )
      },
    })
  }

  return (
    <Dialog open={document !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t('cv.deleteTitle')}</DialogTitle>
          <DialogDescription>{t('cv.deleteDescription')}</DialogDescription>
        </DialogHeader>
        {isReauthError(remove.error) && <ReauthNotice />}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t('cv.deleteCancel')}</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => document && confirm(document.id)}
          >
            {t('cv.delete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function CvView() {
  const { t } = useTranslation()
  const documents = useDocuments()
  const [deleting, setDeleting] = useState<DocumentRead | null>(null)

  return (
    <div className="grid gap-6 rounded-2xl border border-hairline bg-card p-6 sm:p-8">
      {documents.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('common.loading')}
        </p>
      )}
      {documents.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t('cv.loadFailed')}
        </p>
      )}
      {documents.data && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('cv.colName')}</TableHead>
              <TableHead>{t('cv.colAdded')}</TableHead>
              <TableHead>{t('cv.colOffers')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {documents.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  {t('cv.empty')}
                </TableCell>
              </TableRow>
            )}
            {documents.data.map((document) => (
              <CvRow key={document.id} document={document} onDelete={() => setDeleting(document)} />
            ))}
          </TableBody>
        </Table>
      )}
      <DeleteDialog document={deleting} onClose={() => setDeleting(null)} />
    </div>
  )
}
