'use client'

import { Globe02 } from '@untitledui/icons'
import Link from 'next/link'
import { Table, TableCard } from '@/components/application/table/table'
import { EmptyState } from '@/components/application/empty-state/empty-state'
import { Badge, BadgeWithDot } from '@/components/base/badges/badges'
import { Button } from '@/components/base/buttons/button'

export type Health = 'ok' | 'read_only' | 'unavailable' | 'unknown'
export type DomainRow = {
  id: string; server: string; serverFirst: boolean; health?: { label: string; tone: Health; checkedAt?: string }
  domain?: string; company?: string; scope?: string
}
export type AuditRow = { id: string; date: string; action: string; target: string; result: string }

const healthColor = { ok: 'success', read_only: 'warning', unavailable: 'error', unknown: 'gray' } as const

const linkClass = 'rounded-xs text-sm font-semibold text-brand-secondary outline-focus-ring hover:text-brand-secondary_hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2'

export function DomainsByServer({ title, description, rows, labels }: {
  title: string; description: string; rows: DomainRow[]
  labels: { server: string; domain: string; company: string; shortcuts: string; mailboxes: string; aliases: string; storage: string; empty: string; serverEmpty: string }
}) {
  return <TableCard.Root size="sm">
    <TableCard.Header title={title} description={description}
      badge={rows.length ? <Badge type="modern" color="gray" size="sm">{rows.filter(row => row.domain).length}</Badge> : undefined} />
    {rows.length === 0
      ? <EmptyState size="sm" className="px-4 py-10">
        <EmptyState.Header pattern="none"><EmptyState.FeaturedIcon icon={Globe02} color="gray" theme="modern" /></EmptyState.Header>
        <EmptyState.Content className="mb-0"><EmptyState.Description>{labels.empty}</EmptyState.Description></EmptyState.Content>
      </EmptyState>
      : <Table aria-label={title}>
        <Table.Header>
          <Table.Head id="server" label={labels.server} isRowHeader />
          <Table.Head id="domain" label={labels.domain} />
          <Table.Head id="company" label={labels.company} className="max-md:hidden" />
          <Table.Head id="shortcuts" label={labels.shortcuts} />
        </Table.Header>
        <Table.Body items={rows}>
          {row => <Table.Row id={row.id}>
            <Table.Cell>
              <div className="flex flex-col gap-1">
                <span className={row.serverFirst ? 'font-medium text-primary' : 'text-tertiary'}>{row.server}</span>
                {row.serverFirst && row.health && <span className="flex flex-wrap items-center gap-1.5">
                  <BadgeWithDot type="pill-color" color={healthColor[row.health.tone]} size="sm">{row.health.label}</BadgeWithDot>
                  {row.health.checkedAt && <span className="text-xs text-quaternary">{row.health.checkedAt}</span>}
                </span>}
              </div>
            </Table.Cell>
            <Table.Cell>{row.domain ? <span className="font-medium text-primary">{row.domain}</span> : <span className="text-tertiary">{labels.serverEmpty}</span>}</Table.Cell>
            <Table.Cell className="max-md:hidden">{row.company ?? ''}</Table.Cell>
            <Table.Cell>
              {row.scope && <span className="flex flex-wrap gap-x-4 gap-y-1">
                <Link className={linkClass} href={`/caixas-postais?${row.scope}`}>{labels.mailboxes}</Link>
                <Link className={linkClass} href={`/aliases?${row.scope}`}>{labels.aliases}</Link>
                <Link className={linkClass} href="/armazenamento">{labels.storage}</Link>
              </span>}
            </Table.Cell>
          </Table.Row>}
        </Table.Body>
      </Table>}
  </TableCard.Root>
}

export function RecentAudit({ title, summary, rows, allLabel, labels }: {
  title: string; summary: string; rows: AuditRow[]; allLabel: string
  labels: { date: string; action: string; target: string; result: string }
}) {
  return <TableCard.Root size="sm">
    <TableCard.Header title={title} description={summary}
      contentTrailing={<Button color="secondary" size="sm" href="/auditoria">{allLabel}</Button>} />
    {rows.length > 0 && <Table aria-label={title}>
      <Table.Header>
        <Table.Head id="date" label={labels.date} isRowHeader />
        <Table.Head id="action" label={labels.action} />
        <Table.Head id="target" label={labels.target} />
        <Table.Head id="result" label={labels.result} />
      </Table.Header>
      <Table.Body items={rows}>
        {row => <Table.Row id={row.id}>
          <Table.Cell className="whitespace-nowrap">{row.date}</Table.Cell>
          <Table.Cell>{row.action}</Table.Cell>
          <Table.Cell className="break-all">{row.target}</Table.Cell>
          <Table.Cell><BadgeWithDot type="pill-color" color="error" size="sm">{row.result}</BadgeWithDot></Table.Cell>
        </Table.Row>}
      </Table.Body>
    </Table>}
  </TableCard.Root>
}
