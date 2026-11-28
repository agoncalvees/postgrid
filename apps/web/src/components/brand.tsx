import { messages } from '@/i18n/pt-BR'
import { cx } from '@/utils/cx'

/** Marca do Postgrid: envelope desenhado sobre a grade de domínios. */
export function BrandMark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={cx('size-8 shrink-0', className)}>
    <rect width="32" height="32" rx="8" fill={inverse ? '#FFFFFF' : '#1849A9'} />
    <g fill={inverse ? '#1849A9' : '#FFFFFF'} opacity="0.22">
      <rect x="7" y="7" width="5" height="5" rx="1" />
      <rect x="13.5" y="7" width="5" height="5" rx="1" />
      <rect x="20" y="7" width="5" height="5" rx="1" />
    </g>
    <path d="M7 14.5a1.5 1.5 0 0 1 1.5-1.5h15a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 7 23.5z"
      fill="#2563EB" />
    <path d="m7.6 13.9 8.4 6 8.4-6" fill="none" stroke="#EFF6FF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

export function Brand({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return <span className={cx('brand inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight',
    inverse ? 'text-white' : 'text-primary', className)}>
    <BrandMark inverse={inverse} />
    {messages.brand}
  </span>
}
