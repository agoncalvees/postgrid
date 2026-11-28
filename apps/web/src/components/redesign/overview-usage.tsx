import { ArrowRight, HardDrive, Mail01 } from '@untitledui/icons'
import Link from 'next/link'
import { BadgeWithDot } from '@/components/base/badges/badges'
import { overviewMessages as text } from '@/i18n/overview'
import { locale } from '@/i18n/pt-BR'
import type { Actor } from '@/server/access'
import { findMailDomain } from '@/server/inventory'
import { readStorageSnapshot } from '@/server/storage-snapshot'

type Domain = { serverId: string; name: string }

const number = new Intl.NumberFormat(locale)
const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
const compactDomainLimit = 4
const byteUnits = ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB']
const linkClass = 'inline-flex items-center gap-1.5 rounded-xs text-sm font-semibold text-brand-secondary outline-focus-ring hover:text-brand-secondary_hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2'

function formatBytes(input: bigint) {
  let value = Number(input)
  let unit = 0
  while (value >= 1000 && unit < byteUnits.length - 1) {
    value /= 1000
    unit++
  }
  return `${decimal.format(value)} ${byteUnits[unit]}`
}

export function OverviewUsageSkeleton() {
  return <section aria-busy="true" aria-label={text.usage.skeletonLabel} className="min-w-0">
    <div className="border-b border-primary pb-3">
      <div className="h-5 w-44 rounded bg-tertiary motion-safe:animate-pulse" />
      <div className="mt-2 h-4 w-72 max-w-full rounded bg-tertiary motion-safe:animate-pulse" />
    </div>
    <div className="grid grid-cols-1 gap-4 border-b border-secondary py-4 sm:grid-cols-2" aria-hidden="true">
      <div className="h-12 rounded bg-tertiary motion-safe:animate-pulse" />
      <div className="h-12 rounded bg-tertiary motion-safe:animate-pulse" />
    </div>
  </section>
}

export async function OverviewUsage({ actor, domains }: {
  actor: Actor; domains: Domain[]
}) {
  if (!domains.length) return null
  const targets = domains.slice(0, compactDomainLimit)
  const samples = await Promise.allSettled(targets.map(async domain => {
    const endpoint = await findMailDomain(actor, domain.serverId, domain.name)
    return endpoint ? readStorageSnapshot(endpoint, 1800) : null
  }))

  let observed = 0
  let complete = true
  let truncated = false
  let mailboxes = 0
  let available = 0
  let diskBytes = 0n
  let logicalBytes = 0n

  for (const sample of samples) {
    if (sample.status !== 'fulfilled' || !sample.value) continue
    observed++
    complete &&= sample.value.complete
    mailboxes += sample.value.items.length
    if (!sample.value.complete && sample.value.items.length === 500) truncated = true
    for (const item of sample.value.items) {
      if (!item.available) continue
      available++
      diskBytes += BigInt(item.diskBytes)
      logicalBytes += BigInt(item.logicalBytes)
    }
  }

  const totalDomains = domains.length
  const unavailable = observed === 0
  const confirmedZero = observed === totalDomains && complete && mailboxes === 0
  const confirmedComplete = observed === totalDomains && complete && mailboxes > 0 && available === mailboxes

  let badge: { color: 'success' | 'warning' | 'gray' | 'error'; label: string }
  let coverage: string
  if (unavailable) {
    badge = { color: 'error', label: text.usage.badges.unavailable }
    coverage = text.usage.coverage.unavailable
  } else if (confirmedZero) {
    badge = { color: 'gray', label: text.usage.badges.zero }
    coverage = text.usage.coverage.zero(totalDomains)
  } else if (confirmedComplete) {
    badge = { color: 'success', label: text.usage.badges.complete }
    coverage = text.usage.coverage.complete(totalDomains)
  } else {
    badge = { color: 'warning', label: text.usage.badges.partial }
    coverage = observed < totalDomains
      ? text.usage.coverage.partialDomains(observed, totalDomains)
      : text.usage.coverage.partialIncomplete
  }

  const accountsValue = unavailable
    ? text.usage.unavailableValue
    : `${number.format(mailboxes)}${truncated ? '+' : ''}`
  const accountsHint = unavailable
    ? text.usage.accountsUnavailableHint
    : confirmedZero
      ? text.usage.accountsZeroHint
      : truncated
        ? text.usage.accountsTruncatedHint
        : observed < totalDomains
          ? text.usage.accountsSampleHint(observed, totalDomains)
          : text.usage.accountsCompleteHint(totalDomains)

  const diskUnavailable = unavailable || (mailboxes > 0 && available === 0)
  const storageValue = confirmedZero
    ? formatBytes(0n)
    : diskUnavailable
      ? text.usage.storageUnavailableValue
      : formatBytes(diskBytes)
  const storageHint = confirmedZero
    ? text.usage.storageZeroHint
    : diskUnavailable
      ? text.usage.storageUnavailableHint
      : confirmedComplete
        ? text.usage.storageLogicalHint(formatBytes(logicalBytes))
        : mailboxes === 0
          ? text.usage.accountsSampleHint(observed, totalDomains)
          : text.usage.storagePartialHint(available, mailboxes, formatBytes(logicalBytes))

  return <section aria-labelledby="overview-usage-title" className="min-w-0">
    <header className="flex flex-col gap-2 border-b border-primary pb-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="overview-usage-title" className="text-lg font-semibold tracking-tight text-primary">{text.usage.title}</h2>
          <BadgeWithDot type="pill-color" color={badge.color} size="sm">{badge.label}</BadgeWithDot>
        </div>
        <p className="mt-0.5 text-sm text-tertiary">{coverage}</p>
      </div>
      <Link className={linkClass + ' self-start'} href="/armazenamento">{text.usage.openStorage}<ArrowRight className="size-3.5" aria-hidden="true" /></Link>
    </header>
    <dl className="grid grid-cols-1 divide-y divide-secondary border-b border-secondary sm:grid-cols-2 sm:divide-x sm:divide-y-0">
      <div className="min-w-0 py-3.5 sm:pr-5">
        <dt className="flex items-center gap-2 text-sm font-medium text-tertiary">
          <Mail01 className="size-4 shrink-0 text-fg-brand-primary" aria-hidden="true" />
          {text.usage.accountsLabel}
        </dt>
        <dd className={unavailable ? 'mt-1 text-xl font-semibold text-error-primary tabular-nums' : 'mt-1 text-xl font-semibold text-brand-secondary tabular-nums'}>
          {accountsValue}
        </dd>
        <dd className="mt-0.5 text-xs text-tertiary">{accountsHint}</dd>
      </div>
      <div className="min-w-0 py-3.5 sm:pl-5">
        <dt className="flex items-center gap-2 text-sm font-medium text-tertiary">
          <HardDrive className="size-4 shrink-0 text-fg-brand-primary" aria-hidden="true" />
          {text.usage.storageLabel}
        </dt>
        <dd className={diskUnavailable ? 'mt-1 text-xl font-semibold text-error-primary tabular-nums' : 'mt-1 text-xl font-semibold text-brand-secondary tabular-nums'}>
          {storageValue}
        </dd>
        <dd className="mt-0.5 text-xs text-tertiary">{storageHint}</dd>
      </div>
    </dl>
  </section>
}
