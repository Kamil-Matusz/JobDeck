import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/client'
import { type CompanyRead, useCreateCompany } from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function CompanyForm({ onCreated }: { onCreated: (company: CompanyRead) => void }) {
  const { t } = useTranslation()
  const nameId = useId()
  const [name, setName] = useState('')
  const createCompany = useCreateCompany()

  async function submit(event: FormEvent) {
    event.preventDefault()
    const company = await createCompany.mutateAsync({ name: name.trim(), notes: '' })
    setName('')
    onCreated(company)
  }

  return (
    <form onSubmit={(e) => submit(e).catch(() => {})} className="grid gap-2">
      <label htmlFor={nameId} className="text-sm font-medium text-ink">
        {t('company.name')}
      </label>
      <div className="flex gap-2">
        <Input id={nameId} required value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline" disabled={createCompany.isPending}>
          {t('company.add')}
        </Button>
      </div>
      {createCompany.error && (
        <p role="alert" className="text-sm text-destructive">
          {createCompany.error instanceof ApiError && createCompany.error.status === 409
            ? t('company.duplicate')
            : t('company.addFailed')}
        </p>
      )}
    </form>
  )
}
