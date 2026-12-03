import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type OfferStatus, useOffers } from '@/api/hooks'
import { Badge } from '@/components/ui/badge'
import { NativeSelect } from '@/components/ui/native-select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { STATUS_ORDER } from '@/lib/status'
import { cn } from '@/lib/utils'

function formatDate(iso: string | null, language: string) {
  return iso ? new Date(iso).toLocaleDateString(language) : '-'
}

export function OffersTable({ onOpenOffer }: { onOpenOffer?: (id: number) => void }) {
  const { t, i18n } = useTranslation()
  const filterId = useId()
  const archivedId = useId()
  const [status, setStatus] = useState<OfferStatus | ''>('')
  const [includeArchived, setIncludeArchived] = useState(false)
  const offers = useOffers({ status: status || undefined, includeArchived })

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-3">
          <label htmlFor={filterId} className="text-sm font-medium text-ink">
            {t('table.status')}
          </label>
          <NativeSelect
            id={filterId}
            className="w-48"
            value={status}
            onChange={(e) => setStatus(e.target.value as OfferStatus | '')}
          >
            <option value="">{t('table.all')}</option>
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex items-center gap-3">
          <input
            id={archivedId}
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
            className="size-4 accent-ink"
          />
          <label htmlFor={archivedId} className="text-sm text-ink">
            {t('table.showArchived')}
          </label>
        </div>
      </div>

      {offers.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('common.loading')}
        </p>
      )}
      {offers.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t('table.loadFailed')}
        </p>
      )}
      {offers.data && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('table.company')}</TableHead>
              <TableHead>{t('table.position')}</TableHead>
              <TableHead>{t('table.status')}</TableHead>
              <TableHead>{t('table.source')}</TableHead>
              <TableHead>{t('table.appliedAt')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {offers.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  {t('table.empty')}
                </TableCell>
              </TableRow>
            )}
            {offers.data.map((offer) => (
              <TableRow key={offer.id}>
                <TableCell className="max-sm:text-muted-foreground">{offer.company_name}</TableCell>
                <TableCell className="max-sm:order-first max-sm:w-full">
                  <button
                    type="button"
                    onClick={() => onOpenOffer?.(offer.id)}
                    className="text-left font-medium text-ink underline-offset-4 hover:underline"
                  >
                    {offer.title}
                  </button>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{t(`status.${offer.status}`)}</Badge>
                    {offer.archived_at && <Badge variant="secondary">{t('offer.archived')}</Badge>}
                  </div>
                </TableCell>
                <TableCell
                  className={cn('max-sm:text-muted-foreground', !offer.source && 'max-sm:hidden')}
                >
                  {offer.source ?? '-'}
                </TableCell>
                <TableCell
                  data-label={t('table.appliedAt')}
                  className={cn(
                    'max-sm:text-muted-foreground',
                    !offer.applied_at && 'max-sm:hidden',
                  )}
                >
                  {formatDate(offer.applied_at, i18n.language)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
