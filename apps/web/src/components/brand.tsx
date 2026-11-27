import { Mail01 } from '@untitledui/icons'
import { messages } from '@/i18n/pt-BR'
import { cx } from '@/utils/cx'

export function Brand({ className }: { className?: string }) {
  return <span className={cx('brand inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-primary', className)}>
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-solid text-white shadow-xs-skeuomorphic">
      <Mail01 className="size-4.5" aria-hidden="true" />
    </span>
    {messages.brand}
  </span>
}
