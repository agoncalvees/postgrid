'use client'

import { useState } from 'react'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { adminMessages as copy } from '@/i18n/admin-messages'

const SLUG_MAX_LENGTH = 80
const SLUG_PATTERN = '[a-z0-9]+(?:-[a-z0-9]+)*'
const slugField = {
  name: 'slug',
  label: copy.companies.slug,
  isRequired: true,
  maxLength: SLUG_MAX_LENGTH,
  pattern: SLUG_PATTERN,
  hint: copy.companies.slugHint,
  autoComplete: 'off',
}

function slugFromName(name: string) {
  return name.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-/, '').slice(0, SLUG_MAX_LENGTH).replace(/-$/, '')
}

export function CompanyFields({ company }: { company: { name: string; slug: string } }) {
  return <>
    <Input label={copy.name} name="name" isRequired maxLength={120} defaultValue={company.name} />
    <Input {...slugField} defaultValue={company.slug} />
  </>
}

export function NewCompanyFields() {
  const [name, setName] = useState('')
  const [manualSlug, setManualSlug] = useState<string | null>(null)
  const [isEditingSlug, setIsEditingSlug] = useState(false)
  const automaticSlug = slugFromName(name)
  const needsManualSlug = name.trim().length > 0 && !automaticSlug
  const showInput = isEditingSlug || needsManualSlug

  return <>
    <Input label="Nome da empresa" name="name" isRequired maxLength={120} value={name} onChange={setName}
      placeholder="Ex. Aroeira Labs" autoFocus />
    <div className="flex flex-col gap-2 rounded-lg border border-secondary bg-secondary px-3 py-3">
      {!needsManualSlug && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {!showInput && <p className="text-sm font-medium text-secondary">{copy.companies.slug}</p>}
        <Button color="tertiary" size="sm" className="ml-auto px-0" aria-expanded={showInput} onPress={() => {
          if (showInput) setManualSlug(null)
          setIsEditingSlug(!showInput)
        }}>{showInput ? 'Usar identificador automático' : 'Personalizar identificador'}</Button>
      </div>}
      {showInput ?
        <Input {...slugField} hint={needsManualSlug ? 'Informe um identificador com letras de a a z ou números.' : slugField.hint}
          value={manualSlug ?? automaticSlug} onChange={value => { setManualSlug(value); setIsEditingSlug(true) }}
          autoFocus={isEditingSlug} />
        : <>
        <input type="hidden" name="slug" value={automaticSlug} />
        {automaticSlug
          ? <code className="text-sm wrap-anywhere text-primary">{automaticSlug}</code>
          : <p className="text-sm text-tertiary">Gerado a partir do nome.</p>}
      </>}
    </div>
  </>
}
