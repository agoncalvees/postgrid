'use client'

import { useSyncExternalStore } from 'react'
import { formatLocalDateTime, formatUtcDateTime } from '@/components/redesign/date-time'

function subscribe() {
  return () => undefined
}

export function LocalDateTime({ value, className }: { value: string; className?: string }) {
  const utc = formatUtcDateTime(value)
  const display = useSyncExternalStore(subscribe, () => formatLocalDateTime(value), () => utc)

  return <time dateTime={value} title={`Horário UTC: ${utc}`}
    aria-label={`Horário local: ${display}. Horário UTC: ${utc}`} className={className}>{display}</time>
}
