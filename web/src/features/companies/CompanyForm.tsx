import { type FormEvent, useId, useState } from 'react'
import { ApiError } from '@/api/client'
import { type CompanyRead, useCreateCompany } from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function CompanyForm({ onCreated }: { onCreated: (company: CompanyRead) => void }) {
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
        Nazwa firmy
      </label>
      <div className="flex gap-2">
        <Input id={nameId} required value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline" disabled={createCompany.isPending}>
          Dodaj firmę
        </Button>
      </div>
      {createCompany.error && (
        <p role="alert" className="text-sm text-destructive">
          {createCompany.error instanceof ApiError && createCompany.error.status === 409
            ? 'Firma o tej nazwie już istnieje'
            : 'Nie udało się dodać firmy'}
        </p>
      )}
    </form>
  )
}
