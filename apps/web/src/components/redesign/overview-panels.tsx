'use client'

import {
  Check, Lock01, Server01,
} from '@untitledui/icons'
import Image from 'next/image'
import Link from 'next/link'
import { Badge } from '@/components/base/badges/badges'
import { Button } from '@/components/base/buttons/button'
import { LocalDateTime } from '@/components/redesign/local-date-time'

export type Health = 'ok' | 'read_only' | 'unavailable' | 'unknown'
export type AgentRow = { id: string; name: string; health: { label: string; tone: Health }; checkedAt: string | null }
export type ActivityRow = { id: string; dateTime: string; action: string; detail: string; outcome: { label: string; color: 'success' | 'error' | 'warning' | 'gray' } }
export type StepState = 'done' | 'current' | 'todo'
export type OnboardingStep = { id: string; title: string; hint: string; state: StepState; stateLabel: string; action?: { label: string; href: string } }

// read_only também confirma que o agente respondeu; só indisponível usa cor de erro.
const healthColor = { ok: 'success', read_only: 'brand', unavailable: 'error', unknown: 'gray' } as const

const linkClass = 'inline-flex items-center gap-1.5 rounded-xs text-sm font-semibold text-brand-secondary outline-focus-ring hover:text-brand-secondary_hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2'

function SectionHead({ id, title, description }: { id: string; title: string; description?: string }) {
  return <header className="border-b border-primary pb-3">
    <h2 id={id} className="text-lg font-semibold tracking-tight text-primary">{title}</h2>
    {description && <p className="mt-0.5 text-sm text-tertiary">{description}</p>}
  </header>
}

export function WriteState({ hint }: { hint?: string }) {
  return <section aria-labelledby="overview-writes" className="mb-6 flex items-center gap-3 border-l-2 border-fg-brand-primary bg-secondary px-3.5 py-2.5">
    <Lock01 className="size-4 shrink-0 text-fg-brand-primary" aria-hidden="true" />
    <div className="flex min-w-0 flex-1 flex-col gap-x-3 md:flex-row md:items-baseline">
      <h2 id="overview-writes" className="shrink-0 text-sm font-semibold text-primary">Somente leitura</h2>
      {hint && <p className="text-sm text-tertiary">{hint}</p>}
    </div>
  </section>
}

/** Estado inicial: ilustração Corte modular e as próximas ações permitidas ao papel. */
export function Onboarding({ title, description, artSrc, artAlt, stepsLabel, steps, action, secondaryAction }: {
  title: string; description: string; artSrc: string; artAlt: string; stepsLabel: string; steps: OnboardingStep[]
  action?: { label: string; href: string; color?: 'primary' | 'secondary' }
  secondaryAction?: { label: string; href: string }
}) {
  const primary = action ?? steps.find(step => step.state === 'current')?.action
  return <section aria-labelledby="overview-onboarding" className="border-t border-secondary pt-6 pb-2">
    <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:gap-12">
      <div className="flex min-w-0 flex-col gap-6">
        <div>
          <h2 id="overview-onboarding" className="text-display-xs font-semibold tracking-tight text-primary">{title}</h2>
          <p className="mt-2 max-w-prose text-md text-tertiary">{description}</p>
        </div>
        {(primary || secondaryAction) && <div className="flex flex-wrap gap-3 lg:order-last">
          {primary && <Button size="lg" color={action?.color ?? 'primary'} href={primary.href}>{primary.label}</Button>}
          {secondaryAction && <Button size="lg" color="secondary" href={secondaryAction.href}>{secondaryAction.label}</Button>}
        </div>}
        {steps.length > 0 && <ol aria-label={stepsLabel} className="flex flex-col gap-4">
          {steps.map((step, index) => <li key={step.id} className="pg-step flex gap-3" data-state={step.state}
            aria-current={step.state === 'current' ? 'step' : undefined}>
            <span className="pg-step-marker mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold" aria-hidden="true">
              {step.state === 'done' ? <Check className="size-4" /> : index + 1}
            </span>
            <div className="min-w-0">
              <p className="text-md font-semibold text-primary">
                {step.title}<span className="sr-only">: {step.stateLabel}</span>
              </p>
              <p className="text-sm text-tertiary">{step.hint}</p>
            </div>
          </li>)}
        </ol>}
      </div>
      <div className="pg-onboarding-art mx-auto w-full max-w-[360px] overflow-hidden rounded-xl bg-[#f8fafc] p-2 max-lg:row-start-1 max-sm:max-w-[260px]">
        <Image src={artSrc} alt={artAlt} width={560} height={560} unoptimized priority className="h-auto w-full" />
      </div>
    </div>
  </section>
}

/** Lista o estado que cada agente informou na última verificação; não deriva saúde do e-mail. */
export function AgentsPanel({ title, description, rows, empty, allLabel, notChecked, moreLabel }: {
  title: string; description: string; rows: AgentRow[]; empty: string; allLabel: string; notChecked: string; moreLabel: string
}) {
  return <section aria-labelledby="overview-agents" className="min-w-0">
    <SectionHead id="overview-agents" title={title} description={description} />
    {rows.length === 0
      ? <p className="border-b border-secondary py-6 text-sm text-tertiary">{empty}</p>
      : <ul className="divide-y divide-secondary border-b border-secondary">
        {rows.slice(0, 4).map(row => <li key={row.id} className="flex items-start gap-3 py-3">
          <Server01 className="mt-0.5 size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-primary" title={row.name}>{row.name}</p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <Badge type="pill-color" color={healthColor[row.health.tone]} size="sm">{row.health.label}</Badge>
              {row.checkedAt
                ? <LocalDateTime value={row.checkedAt} className="pg-local-date-time text-xs text-quaternary tabular-nums" />
                : <span className="text-xs text-quaternary">{notChecked}</span>}
            </p>
          </div>
        </li>)}
      </ul>}
    {rows.length > 4 && <p className="pt-2 text-xs text-tertiary">{moreLabel}</p>}
    <div className="pt-3">
      <Link className={linkClass} href="/servidores">{allLabel}</Link>
    </div>
  </section>
}

/** Eventos recentes da auditoria (somente master), em seção aberta com divisórias. */
export function RecentActivity({ title, summary, rows, allLabel, empty, targetLabel }: {
  title: string; summary?: string; rows: ActivityRow[]; allLabel: string; empty: string; targetLabel: string
}) {
  return <section aria-labelledby="overview-activity" className="min-w-0">
    <SectionHead id="overview-activity" title={title} description={summary} />
    {rows.length === 0
      ? <p className="border-b border-secondary py-6 text-sm text-tertiary">{empty}</p>
      : <ol className="divide-y divide-secondary border-b border-secondary">
        {rows.map(row => <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary">{row.action}</p>
            <p className="line-clamp-2 text-xs wrap-anywhere text-tertiary" title={row.detail}><span className="sr-only">{targetLabel}: </span>{row.detail}</p>
          </div>
          <Badge type="pill-color" color={row.outcome.color} size="sm" className="justify-self-end">{row.outcome.label}</Badge>
          <LocalDateTime value={row.dateTime} className="pg-local-date-time col-span-2 text-xs text-quaternary tabular-nums" />
        </li>)}
      </ol>}
    <div className="pt-3">
      <Link className={linkClass} href="/auditoria">{allLabel}</Link>
    </div>
  </section>
}
