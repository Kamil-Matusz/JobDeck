import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  type CompanyRead,
  useCompanies,
  useDeleteCompany,
  useMarkCompanyChecked,
} from '@/api/hooks'
import { ApiError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCheckedAgo, sortCompanies } from '@/lib/companies'
import { CompanyForm } from './CompanyForm'

function CompanyRow({
  company,
  now,
  onEdit,
}: {
  company: CompanyRead
  now: Date
  onEdit: () => void
}) {
  const { t, i18n } = useTranslation()
  const markChecked = useMarkCompanyChecked()
  const deleteCompany = useDeleteCompany()
  const hasOffers = company.offers_count > 0

  return (
    <TableRow>
      <TableCell className="font-medium text-ink">{company.name}</TableCell>
      <TableCell className="max-w-xs truncate" title={company.careers_url ?? undefined}>
        {company.careers_url ? (
          <a
            href={company.careers_url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline-offset-4 hover:underline"
          >
            {company.careers_url.replace(/^https?:\/\//, '')}
          </a>
        ) : (
          '-'
        )}
      </TableCell>
      <TableCell>
        {company.last_checked_at
          ? formatCheckedAgo(company.last_checked_at, now, i18n.language)
          : t('companies.never')}
      </TableCell>
      <TableCell>{company.offers_count}</TableCell>
      <TableCell className="max-w-xs truncate" title={company.notes || undefined}>
        {company.notes || '-'}
      </TableCell>
      <TableCell>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={markChecked.isPending}
            aria-label={t('companies.markCheckedLabel', { name: company.name })}
            onClick={() =>
              markChecked.mutate(company.id, {
                onError: () => toast.error(t('companies.checkFailed')),
              })
            }
          >
            {t('companies.markChecked')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            aria-label={t('companies.editLabel', { name: company.name })}
            onClick={onEdit}
          >
            {t('companies.edit')}
          </Button>
          <span title={hasOffers ? t('companies.deleteBlocked') : undefined}>
            <Button
              size="sm"
              variant="outline"
              disabled={hasOffers || deleteCompany.isPending}
              aria-label={t('companies.deleteLabel', { name: company.name })}
              onClick={() =>
                deleteCompany.mutate(company.id, {
                  onError: (error) =>
                    toast.error(
                      error instanceof ApiError && error.status === 409
                        ? t('companies.deleteBlocked')
                        : t('companies.deleteFailed'),
                    ),
                })
              }
            >
              {t('companies.delete')}
            </Button>
          </span>
        </div>
      </TableCell>
    </TableRow>
  )
}

export function CompaniesView() {
  const { t } = useTranslation()
  const companies = useCompanies()
  const [now] = useState(() => new Date())
  const [editing, setEditing] = useState<CompanyRead | null>(null)

  return (
    <div className="grid gap-6 rounded-2xl border border-hairline bg-card p-6 sm:p-8">
      <CompanyForm withDetails onSaved={() => {}} />

      {companies.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('common.loading')}
        </p>
      )}
      {companies.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t('companies.loadFailed')}
        </p>
      )}
      {companies.data && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('companies.colName')}</TableHead>
              <TableHead>{t('companies.colCareers')}</TableHead>
              <TableHead>{t('companies.colChecked')}</TableHead>
              <TableHead>{t('companies.colOffers')}</TableHead>
              <TableHead>{t('companies.colNotes')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {companies.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground">
                  {t('companies.empty')}
                </TableCell>
              </TableRow>
            )}
            {sortCompanies(companies.data).map((company) => (
              <CompanyRow
                key={company.id}
                company={company}
                now={now}
                onEdit={() => setEditing(company)}
              />
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('companies.editTitle')}</DialogTitle>
          </DialogHeader>
          {editing && <CompanyForm company={editing} onSaved={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
