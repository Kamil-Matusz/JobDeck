import { useId, useState } from 'react'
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
import { STATUS_LABELS, STATUS_ORDER } from '@/lib/status'

function formatDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString('pl-PL') : '-'
}

export function OffersTable({ onOpenOffer }: { onOpenOffer?: (id: number) => void }) {
  const filterId = useId()
  const [status, setStatus] = useState<OfferStatus | ''>('')
  const offers = useOffers(status ? { status } : {})

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3">
        <label htmlFor={filterId} className="text-sm font-medium text-ink">
          Status
        </label>
        <NativeSelect
          id={filterId}
          className="w-48"
          value={status}
          onChange={(e) => setStatus(e.target.value as OfferStatus | '')}
        >
          <option value="">Wszystkie</option>
          {STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </NativeSelect>
      </div>

      {offers.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Ładowanie…
        </p>
      )}
      {offers.isError && (
        <p role="alert" className="text-sm text-destructive">
          Nie udało się wczytać ofert
        </p>
      )}
      {offers.data && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Firma</TableHead>
              <TableHead>Stanowisko</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Źródło</TableHead>
              <TableHead>Wysłano</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {offers.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  Brak ofert
                </TableCell>
              </TableRow>
            )}
            {offers.data.map((offer) => (
              <TableRow key={offer.id}>
                <TableCell>{offer.company_name}</TableCell>
                <TableCell>
                  <button
                    type="button"
                    onClick={() => onOpenOffer?.(offer.id)}
                    className="text-left font-medium text-ink underline-offset-4 hover:underline"
                  >
                    {offer.title}
                  </button>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{STATUS_LABELS[offer.status]}</Badge>
                </TableCell>
                <TableCell>{offer.source ?? '-'}</TableCell>
                <TableCell>{formatDate(offer.applied_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
