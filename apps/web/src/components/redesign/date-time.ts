import { locale } from '../../i18n/pt-BR'

export function formatUtcDateTime(iso: string) {
  return `${new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(iso))} UTC`
}

export function formatLocalDateTime(iso: string, timeZone?: string) {
  const date = new Date(iso)
  const local = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short', timeZone }).format(date)
  const zone = new Intl.DateTimeFormat(locale, { timeZoneName: 'short', timeZone }).formatToParts(date)
    .find(part => part.type === 'timeZoneName')?.value
  return zone ? `${local} ${zone}` : local
}
