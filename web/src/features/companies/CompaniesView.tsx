import { Plus } from 'lucide-react'
import { useId, useState } from 'react'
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCheckedAgo, sortCompanies } from '@/lib/companies'
import { cn } from '@/lib/utils'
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

  function remove() {
    if (hasOffers) {
      toast.error(t('companies.deleteBlocked'))
      return
    }
    deleteCompany.mutate(company.id, {
      onError: (error) =>
        toast.error(
          error instanceof ApiError && error.status === 409
            ? t('companies.deleteBlocked')
            : t('companies.deleteFailed'),
        ),
    })
  }

  return (
    <TableRow>
      <TableCell className="font-medium text-ink max-sm:w-full">{company.name}</TableCell>
      <TableCell
        className={cn(
          'max-w-xs truncate max-sm:w-full max-sm:max-w-none max-sm:whitespace-nowrap',
          !company.careers_url && 'max-sm:hidden',
        )}
        title={company.careers_url ?? undefined}
      >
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
      <TableCell data-label={t('companies.colChecked')} className="max-sm:text-muted-foreground">
        {company.last_checked_at
          ? formatCheckedAgo(company.last_checked_at, now, i18n.language)
          : t('companies.never')}
      </TableCell>
      <TableCell data-label={t('companies.colOffers')} className="max-sm:text-muted-foreground">
        {company.offers_count}
      </TableCell>
      <TableCell
        className={cn(
          'max-w-xs whitespace-normal break-words max-sm:w-full max-sm:max-w-none',
          !company.notes && 'max-sm:hidden',
        )}
      >
        {company.notes || '-'}
      </TableCell>
      <TableCell className="max-sm:mt-2 max-sm:w-full">
        <div className="flex flex-wrap gap-2">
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
          {/* aria-disabled instead of disabled, so touch and keyboard users can still learn why. */}
          <Button
            size="sm"
            variant="outline"
            disabled={deleteCompany.isPending}
            aria-disabled={hasOffers}
            title={hasOffers ? t('companies.deleteBlocked') : undefined}
            className="aria-disabled:opacity-50"
            aria-label={t('companies.deleteLabel', { name: company.name })}
            onClick={remove}
          >
            {t('companies.delete')}
          </Button>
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
  const titleId = useId()

  return (
    <section
      aria-labelledby={titleId}
      className="grid gap-6 rounded-2xl border border-hairline bg-card p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id={titleId} className="font-heading text-2xl font-light text-ink">
            {t('companies.title')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('companies.hint')}</p>
        </div>
        <NewCompanyDialog />
      </div>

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
    </section>
  )
}

function NewCompanyDialog() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus aria-hidden />
          {t('company.add')}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('companies.newTitle')}</DialogTitle>
        </DialogHeader>
        <CompanyForm withDetails onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
