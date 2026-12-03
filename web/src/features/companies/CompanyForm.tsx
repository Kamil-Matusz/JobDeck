import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/client'
import { type CompanyRead, useCreateCompany, useUpdateCompany } from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Props = {
  company?: CompanyRead
  withDetails?: boolean
  onSaved: (company: CompanyRead) => void
}

export function CompanyForm({ company, withDetails, onSaved }: Props) {
  const { t } = useTranslation()
  const nameId = useId()
  const careersId = useId()
  const notesId = useId()
  const [name, setName] = useState(company?.name ?? '')
  const [careersUrl, setCareersUrl] = useState(company?.careers_url ?? '')
  const [notes, setNotes] = useState(company?.notes ?? '')
  const createCompany = useCreateCompany()
  const updateCompany = useUpdateCompany()
  const mutation = company ? updateCompany : createCompany
  const showDetails = withDetails || company !== undefined

  async function submit(event: FormEvent) {
    event.preventDefault()
    const data = {
      name: name.trim(),
      careers_url: careersUrl.trim() || null,
      notes,
    }
    const saved = company
      ? await updateCompany.mutateAsync({ id: company.id, data })
      : await createCompany.mutateAsync(data)
    if (!company) {
      setName('')
      setCareersUrl('')
      setNotes('')
    }
    onSaved(saved)
  }

  return (
    <form onSubmit={(e) => submit(e).catch(() => {})} className="grid gap-2">
      <label htmlFor={nameId} className="text-sm font-medium text-ink">
        {t('company.name')}
      </label>
      <div className="flex gap-2">
        <Input id={nameId} required value={name} onChange={(e) => setName(e.target.value)} />
        {!showDetails && (
          <Button type="submit" variant="outline" disabled={mutation.isPending}>
            {t('company.add')}
          </Button>
        )}
      </div>
      {showDetails && (
        <>
          <label htmlFor={careersId} className="text-sm font-medium text-ink">
            {t('company.careersUrl')}
          </label>
          <Input
            id={careersId}
            type="url"
            value={careersUrl}
            onChange={(e) => setCareersUrl(e.target.value)}
          />
          <label htmlFor={notesId} className="text-sm font-medium text-ink">
            {t('company.notes')}
          </label>
          <Input id={notesId} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div>
            <Button type="submit" variant="outline" disabled={mutation.isPending}>
              {company ? t('company.save') : t('company.add')}
            </Button>
          </div>
        </>
      )}
      {mutation.error && (
        <p role="alert" className="text-sm text-destructive">
          {mutation.error instanceof ApiError && mutation.error.status === 409
            ? t('company.duplicate')
            : t('company.saveFailed')}
        </p>
      )}
    </form>
  )
}
