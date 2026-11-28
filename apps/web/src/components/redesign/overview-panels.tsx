'use client'

import {
  ArrowRight, ArrowUpRight, Building07, Check, ClockRewind, Edit05,
  Globe02, HardDrive, Link03, Lock01, Mail01, Server01, Shield01,
} from '@untitledui/icons'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Table } from '@/components/application/table/table'
import { EmptyState } from '@/components/application/empty-state/empty-state'
import { Badge, BadgeWithDot } from '@/components/base/badges/badges'
import { Button } from '@/components/base/buttons/button'

export type Health = 'ok' | 'read_only' | 'unavailable' | 'unknown'
export type GlobalDomainRow = { id: string; server: string; serverFirst: boolean; domain: string; company: string; scope: string }
export type ManagerDomainRow = { id: string; domain: string; company: string }
export type CompanyRow = { id: string; initials: string; name: string; subtitle: string; domainsLabel: string; href: string }
export type AgentRow = { id: string; name: string; domains: string; health: { label: string; tone: Health }; checkedAt: string }
export type ActivityRow = { id: string; date: string; dateTime: string; action: string; detail: string; outcome: { label: string; color: 'success' | 'error' | 'warning' | 'gray' } }
export type TaskItem = { id: string; title: string; description: string; href: string; icon: 'mailboxes' | 'aliases' | 'storage' | 'domains' | 'company' | 'security'; badge?: string }
export type StepState = 'done' | 'current' | 'todo'
export type OnboardingStep = { id: string; title: string; hint: string; state: StepState; stateLabel: string; action?: { label: string; href: string } }

// read_only também confirma que o agente respondeu; só indisponível usa cor de erro.
const healthColor = { ok: 'success', read_only: 'brand', unavailable: 'error', unknown: 'gray' } as const

const taskIcons = {
  mailboxes: Mail01,
  aliases: Link03,
  storage: HardDrive,
  domains: Globe02,
  company: Building07,
  security: Shield01,
} as const

const linkClass = 'inline-flex items-center gap-1.5 rounded-xs text-sm font-semibold text-brand-secondary outline-focus-ring hover:text-brand-secondary_hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2'

function SectionHead({ id, title, description, badge, trailing }: {
  id: string; title: string; description?: string; badge?: ReactNode; trailing?: ReactNode
}) {
  return <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5 border-b border-primary pb-3">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className="text-lg font-semibold tracking-tight text-primary">{title}</h2>
        {badge}
      </div>
      {description && <p className="mt-0.5 text-sm text-tertiary">{description}</p>}
    </div>
    {trailing}
  </header>
}

/** Estado efetivo de escrita de e-mail em faixa editorial discreta, separada das métricas. */
export function WriteState({ title, state, hint, writable }: { title: string; state: string; hint: string; writable: boolean }) {
  const Icon = writable ? Edit05 : Lock01
  return <section aria-labelledby="overview-writes"
    className={writable
      ? 'mb-6 flex items-start gap-3 border-l-2 border-fg-success-primary bg-success-primary px-3.5 py-2.5 md:items-center md:px-4'
      : 'mb-6 flex items-start gap-3 border-l-2 border-fg-brand-primary bg-secondary px-3.5 py-2.5 md:items-center md:px-4'}>
    <Icon className={writable ? 'mt-0.5 size-4 shrink-0 text-fg-success-primary md:mt-0' : 'mt-0.5 size-4 shrink-0 text-fg-brand-primary md:mt-0'} aria-hidden="true" />
    <div className="flex min-w-0 flex-1 flex-col gap-x-3 md:flex-row md:items-baseline">
      <h2 id="overview-writes" className="shrink-0 text-sm font-semibold text-primary">{title}: {state}</h2>
      <p className="text-sm text-tertiary">{hint}</p>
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
          {primary && <Button size="lg" color={action?.color ?? 'primary'} href={primary.href} iconTrailing={ArrowRight}>{primary.label}</Button>}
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

/** Empresas administradas em seção aberta com links diretos para /empresas/{id}. */
export function CompaniesPanel({ title, description, rows, total, allLabel, empty }: {
  title: string; description: string; rows: CompanyRow[]; total: number; allLabel: string; empty: string
}) {
  return <section aria-labelledby="overview-companies" className="min-w-0">
    <SectionHead id="overview-companies" title={title} description={description}
      badge={total ? <Badge type="modern" color="gray" size="sm">{total}</Badge> : undefined}
      trailing={total > 0 ? <Link className={linkClass} href="/empresas">{allLabel}<ArrowRight className="size-3.5" aria-hidden="true" /></Link> : undefined} />
    {rows.length === 0
      ? <EmptyState size="sm" className="border-b border-secondary py-10">
        <EmptyState.Header pattern="none"><EmptyState.FeaturedIcon icon={Building07} color="gray" theme="modern" /></EmptyState.Header>
        <EmptyState.Content className="mb-0"><EmptyState.Description>{empty}</EmptyState.Description></EmptyState.Content>
      </EmptyState>
      : <ul className="divide-y divide-secondary border-b border-secondary">
        {rows.map(row => <li key={row.id}>
          <Link href={row.href}
            className="flex min-h-[60px] items-center gap-3 px-2 py-3 outline-focus-ring transition duration-100 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
            <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-primary text-xs font-semibold text-brand-secondary">
              {row.initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold wrap-anywhere text-primary">{row.name}</span>
              <span className="block text-xs wrap-anywhere text-tertiary">{row.subtitle}</span>
            </span>
            <span className="shrink-0 text-xs font-medium text-tertiary tabular-nums">{row.domainsLabel}</span>
            <ArrowUpRight className="size-4 shrink-0 text-fg-brand-primary" aria-hidden="true" />
          </Link>
        </li>)}
      </ul>}
  </section>
}

/** Domínios no escopo global em seção aberta, com coluna de servidor para administradores/operadores. */
export function DomainsByServer({ title, description, rows, total, allLabel, labels }: {
  title: string; description: string; rows: GlobalDomainRow[]; total: number; allLabel: string
  labels: { server: string; domain: string; company: string; shortcuts: string; mailboxes: string; aliases: string; empty: string }
}) {
  return <section aria-labelledby="overview-domains" className="min-w-0">
    <SectionHead id="overview-domains" title={title} description={description}
      badge={total ? <Badge type="modern" color="gray" size="sm">{total}</Badge> : undefined}
      trailing={total > rows.length ? <Link className={linkClass} href="/dominios">{allLabel}<ArrowRight className="size-3.5" aria-hidden="true" /></Link> : undefined} />
    {rows.length === 0
      ? <EmptyState size="sm" className="border-b border-secondary py-10">
        <EmptyState.Header pattern="none"><EmptyState.FeaturedIcon icon={Globe02} color="gray" theme="modern" /></EmptyState.Header>
        <EmptyState.Content className="mb-0"><EmptyState.Description>{labels.empty}</EmptyState.Description></EmptyState.Content>
      </EmptyState>
      : <div className="border-b border-secondary">
        <Table size="sm" aria-label={title}>
          <Table.Header className="bg-transparent [&>tr>th]:px-2">
            <Table.Head id="domain" label={labels.domain} isRowHeader />
            <Table.Head id="company" label={labels.company} className="max-md:hidden" />
            <Table.Head id="server" label={labels.server} className="max-sm:hidden" />
            <Table.Head id="shortcuts" label={labels.shortcuts} />
          </Table.Header>
          <Table.Body items={rows}>
            {row => <Table.Row id={row.id} className="[&>td]:px-2">
              <Table.Cell><span className="font-medium wrap-anywhere text-primary">{row.domain}</span></Table.Cell>
              <Table.Cell className="max-md:hidden"><span className="wrap-anywhere">{row.company}</span></Table.Cell>
              <Table.Cell className="max-sm:hidden"><span className={row.serverFirst ? 'text-secondary' : 'text-quaternary'}>{row.server}</span></Table.Cell>
              <Table.Cell>
                <span className="flex flex-wrap gap-x-4 gap-y-1">
                  <Link className={linkClass} href={`/caixas-postais?${row.scope}`} aria-label={`${labels.mailboxes} de ${row.domain}`}>{labels.mailboxes}</Link>
                  <Link className={linkClass} href={`/aliases?${row.scope}`} aria-label={`${labels.aliases} de ${row.domain}`}>{labels.aliases}</Link>
                </span>
              </Table.Cell>
            </Table.Row>}
          </Table.Body>
        </Table>
      </div>}
  </section>
}

/** Domínios do gestor em seção aberta: sem nomes, contagens ou IDs de servidor na abertura. */
export function ManagerDomains({ title, description, rows, total, allLabel, labels }: {
  title: string; description: string; rows: ManagerDomainRow[]; total: number; allLabel: string
  labels: { domain: string; company: string; shortcuts: string; mailboxes: string; aliases: string; empty: string }
}) {
  return <section aria-labelledby="overview-manager-domains" className="min-w-0">
    <SectionHead id="overview-manager-domains" title={title} description={description}
      badge={total ? <Badge type="modern" color="gray" size="sm">{total}</Badge> : undefined}
      trailing={total > rows.length ? <Link className={linkClass} href="/dominios">{allLabel}<ArrowRight className="size-3.5" aria-hidden="true" /></Link> : undefined} />
    {rows.length === 0
      ? <EmptyState size="sm" className="border-b border-secondary py-10">
        <EmptyState.Header pattern="none"><EmptyState.FeaturedIcon icon={Globe02} color="gray" theme="modern" /></EmptyState.Header>
        <EmptyState.Content className="mb-0"><EmptyState.Description>{labels.empty}</EmptyState.Description></EmptyState.Content>
      </EmptyState>
      : <div className="border-b border-secondary">
        <Table size="sm" aria-label={title}>
          <Table.Header className="bg-transparent [&>tr>th]:px-2">
            <Table.Head id="domain" label={labels.domain} isRowHeader />
            <Table.Head id="company" label={labels.company} className="max-sm:hidden" />
            <Table.Head id="shortcuts" label={labels.shortcuts} />
          </Table.Header>
          <Table.Body items={rows}>
            {row => <Table.Row id={row.id} className="[&>td]:px-2">
              <Table.Cell>
                <span className="block font-medium wrap-anywhere text-primary">{row.domain}</span>
                <span className="block text-xs wrap-anywhere text-tertiary sm:hidden">{row.company}</span>
              </Table.Cell>
              <Table.Cell className="max-sm:hidden"><span className="wrap-anywhere">{row.company}</span></Table.Cell>
              <Table.Cell>
                <span className="flex flex-wrap gap-x-4 gap-y-1">
                  <Link className={linkClass} href="/caixas-postais" aria-label={`${labels.mailboxes} de ${row.domain}`}>{labels.mailboxes}</Link>
                  <Link className={linkClass} href="/aliases" aria-label={`${labels.aliases} de ${row.domain}`}>{labels.aliases}</Link>
                </span>
              </Table.Cell>
            </Table.Row>}
          </Table.Body>
        </Table>
      </div>}
  </section>
}

/** Tarefas disponíveis para o gestor em seção aberta com divisórias. */
export function ManagerTasksPanel({ title, description, tasks }: {
  title: string; description: string; tasks: TaskItem[]
}) {
  return <section aria-labelledby="overview-tasks" className="min-w-0">
    <SectionHead id="overview-tasks" title={title} description={description} />
    <ul className="divide-y divide-secondary border-b border-secondary">
      {tasks.map(task => {
        const Icon = taskIcons[task.icon]
        return <li key={task.id}>
          <Link href={task.href}
            className="flex items-start gap-3 px-2 py-3.5 outline-focus-ring transition duration-100 hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-[-2px]">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-primary text-fg-brand-primary">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-primary">{task.title}</span>
                {task.badge && <Badge type="pill-color" color="gray" size="sm">{task.badge}</Badge>}
              </span>
              <span className="mt-0.5 block text-xs text-tertiary">{task.description}</span>
            </span>
            <ArrowRight className="mt-1 size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
          </Link>
        </li>
      })}
    </ul>
  </section>
}

/** Lista o estado que cada agente informou na última verificação; não deriva saúde do e-mail. */
export function AgentsPanel({ title, description, rows, empty, allLabel }: {
  title: string; description: string; rows: AgentRow[]; empty: string; allLabel: string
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
            <p className="text-sm text-tertiary">{row.domains}</p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <BadgeWithDot type="pill-color" color={healthColor[row.health.tone]} size="sm">{row.health.label}</BadgeWithDot>
              <span className="text-xs text-quaternary">{row.checkedAt}</span>
            </p>
          </div>
        </li>)}
      </ul>}
    <div className="pt-3">
      <Link className={linkClass} href="/servidores">{allLabel}<ArrowRight className="size-3.5" aria-hidden="true" /></Link>
    </div>
  </section>
}

/** Eventos recentes da auditoria (somente master), em seção aberta com divisórias. */
export function RecentActivity({ title, summary, rows, allLabel, empty, targetLabel }: {
  title: string; summary: string; rows: ActivityRow[]; allLabel: string; empty: string; targetLabel: string
}) {
  return <section aria-labelledby="overview-activity" className="min-w-0">
    <SectionHead id="overview-activity" title={title} description={summary} />
    {rows.length === 0
      ? <div className="flex items-center gap-3 border-b border-secondary py-6">
        <ClockRewind className="size-5 shrink-0 text-fg-quaternary" aria-hidden="true" />
        <p className="text-sm text-tertiary">{empty}</p>
      </div>
      : <ol className="divide-y divide-secondary border-b border-secondary">
        {rows.map(row => <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary">{row.action}</p>
            <p className="line-clamp-2 text-xs wrap-anywhere text-tertiary" title={row.detail}><span className="sr-only">{targetLabel}: </span>{row.detail}</p>
          </div>
          <BadgeWithDot type="pill-color" color={row.outcome.color} size="sm" className="justify-self-end">{row.outcome.label}</BadgeWithDot>
          <time dateTime={row.dateTime} className="col-span-2 text-xs text-quaternary tabular-nums">{row.date}</time>
        </li>)}
      </ol>}
    <div className="pt-3">
      <Link className={linkClass} href="/auditoria">{allLabel}<ArrowRight className="size-3.5" aria-hidden="true" /></Link>
    </div>
  </section>
}
