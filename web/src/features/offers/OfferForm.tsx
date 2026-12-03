import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@/api/client'
import { type OfferRead, useCompanies, useCreateOffer } from '@/api/hooks'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { CompanyForm } from '@/features/companies/CompanyForm'

const NEW_COMPANY = 'new'

type Props = {
  onCreated?: (offer: OfferRead) => void
  onOpenOffer?: (id: number) => void
}

export function OfferForm({ onCreated, onOpenOffer }: Props) {
  const { t } = useTranslation()
  const formId = useId()
  const companyFieldId = useId()
  const titleId = useId()
  const urlId = useId()
  const [companyId, setCompanyId] = useState('')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const companies = useCompanies()
  const createOffer = useCreateOffer()
  const companyChosen = companyId !== '' && companyId !== NEW_COMPANY

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!companyChosen) return
    const offer = await createOffer.mutateAsync({
      company_id: Number(companyId),
      title: title.trim(),
      url: url.trim(),
      notes: '',
    })
    setTitle('')
    setUrl('')
    onCreated?.(offer)
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor={companyFieldId} className="text-sm font-medium text-ink">
          {t('offer.company')}
        </label>
        <NativeSelect
          id={companyFieldId}
          form={formId}
          required
          value={companyId}
          onChange={(e) => setCompanyId(e.target.value)}
        >
          <option value="" disabled>
            {companies.isPending ? t('common.loading') : t('offer.chooseCompany')}
          </option>
          {companies.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value={NEW_COMPANY}>{t('offer.newCompany')}</option>
        </NativeSelect>
      </div>

      {companyId === NEW_COMPANY && (
        <CompanyForm onCreated={(company) => setCompanyId(String(company.id))} />
      )}

      <form id={formId} onSubmit={(e) => submit(e).catch(() => {})} className="grid gap-4">
        <div className="grid gap-2">
          <label htmlFor={titleId} className="text-sm font-medium text-ink">
            {t('offer.position')}
          </label>
          <Input id={titleId} required value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <label htmlFor={urlId} className="text-sm font-medium text-ink">
            {t('offer.url')}
          </label>
          <Input
            id={urlId}
            type="url"
            required
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </div>
        {createOffer.error && <OfferError error={createOffer.error} onOpenOffer={onOpenOffer} />}
        <Button type="submit" disabled={!companyChosen || createOffer.isPending}>
          {t('offer.submit')}
        </Button>
      </form>
    </div>
  )
}

function OfferError({ error, onOpenOffer }: { error: Error; onOpenOffer?: (id: number) => void }) {
  const { t } = useTranslation()
  const existingId = error instanceof ApiError && error.status === 409 ? existingOfferId(error) : null

  if (existingId === null) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t('offer.addFailed')}
      </p>
    )
  }
  return (
    <p role="alert" className="text-sm text-ink">
      {t('offer.duplicate')}{' '}
      <a
        href={`?offer=${existingId}`}
        onClick={(e) => {
          if (!onOpenOffer) return
          e.preventDefault()
          onOpenOffer(existingId)
        }}
        className="font-medium underline underline-offset-4"
      >
        {t('offer.showExisting')}
      </a>
    </p>
  )
}

function existingOfferId(error: ApiError): number | null {
  const body = error.body as { existing_offer_id?: unknown } | null
  return typeof body?.existing_offer_id === 'number' ? body.existing_offer_id : null
}
