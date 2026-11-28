import { NativeSelect as UntitledSelect } from '@/components/base/select/select-native'

export type SelectChoice = { id: string; name: string }

export function NativeSelect({ name, label, choices, placeholder, required = true, hint }: {
  name: string; label: string; choices: SelectChoice[]; placeholder: string; required?: boolean; hint?: string
}) {
  return <UntitledSelect name={name} label={label} hint={hint} required={required} defaultValue=""
    options={[{ label: placeholder, value: '' }, ...choices.map(choice => ({ label: choice.name, value: choice.id }))]} />
}
