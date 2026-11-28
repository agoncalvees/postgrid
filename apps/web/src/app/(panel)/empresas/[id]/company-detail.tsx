'use client'

import Link from 'next/link'
import { ArrowLeft, CheckCircle, Copy01, Globe04, Server01, User01 } from '@untitledui/icons'
import { useState } from 'react'
import { BadgeWithDot } from '@/components/base/badges/badges'
import { ButtonUtility } from '@/components/base/buttons/button-utility'
import { TableCard, Table } from '@/components/application/table/table'
import { EmptyState } from '@/components/application/empty-state/empty-state'
import { PageHeading } from '@/components/page-heading'

type Domain = { name: string; server?: string }
type Manager = { userId: string; name: string; email: string; active: boolean }

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase() || '?'
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [status, setStatus] = useState<'idle' | 'ok' | 'err'>('idle')

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('ok')
    } catch {
      setStatus('err')
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <code className="min-w-0 font-mono text-sm wrap-anywhere text-tertiary">{value}</code>
      <ButtonUtility
        size="xs"
        color="tertiary"
        icon={status === 'ok' ? CheckCircle : Copy01}
        tooltip={status === 'ok' ? `${label} copiado` : status === 'err' ? 'Selecione para copiar' : `Copiar ${label.toLowerCase()}`}
        aria-label={`Copiar ${label.toLowerCase()} de ${value}`}
        onPress={() => void copy()}
        className="shrink-0"
      />
    </div>
  )
}

export function CompanyDetail({
  company,
  domains,
  managers,
  isMaster,
  showServers,
}: {
  company: { id: string; name: string; slug: string }
  domains: Domain[]
  managers: Manager[] | null
  isMaster: boolean
  showServers: boolean
}) {
  return (
    <>
      <div className="mb-4 md:mb-6">
        <Link
          href="/empresas"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-tertiary hover:text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Empresas
        </Link>
      </div>

      <PageHeading
        title={company.name}
        description={isMaster ? 'Domínios e gestores vinculados a esta empresa.' : 'Identificação e domínios vinculados à empresa.'}
      />

      {/* Identificador */}
      <section aria-labelledby="empresa-id-heading" className="mb-6">
        <div className="border-b border-secondary pb-4">
          <h2 id="empresa-id-heading" className="mb-3 text-sm font-semibold text-primary">
            Identificação
          </h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-tertiary">Nome</dt>
              <dd className="mt-1 text-sm font-medium wrap-anywhere text-primary">{company.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-tertiary">Identificador</dt>
              <dd className="mt-1">
                <CopyField label="Identificador" value={company.slug} />
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Domínios */}
      <section aria-label="Domínios vinculados" className="mb-6">
        <TableCard.Root size="sm">
          <TableCard.Header
            title="Domínios vinculados"
            badge={String(domains.length)}
          />
          {domains.length > 0 ? (
            <Table aria-label="Domínios vinculados a esta empresa">
              <Table.Header>
                <Table.Head id="domain-name" label="Domínio" isRowHeader />
                {showServers && <Table.Head id="domain-server" label="Servidor" className="max-sm:hidden" />}
              </Table.Header>
              <Table.Body items={domains.map((d, i) => ({ ...d, id: `${i}` }))}>
                {item => (
                  <Table.Row id={item.id} className="h-11">
                    <Table.Cell className="py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Globe04 className="size-4 shrink-0 text-quaternary" aria-hidden="true" />
                        <code className="min-w-0 font-mono text-sm wrap-anywhere text-primary">{item.name}</code>
                      </div>
                    </Table.Cell>
                    {showServers && <Table.Cell className="py-2 max-sm:hidden">
                      <div className="flex min-w-0 items-center gap-2">
                        <Server01 className="size-4 shrink-0 text-quaternary" aria-hidden="true" />
                        <span className="text-sm wrap-anywhere text-secondary">{item.server}</span>
                      </div>
                    </Table.Cell>}
                  </Table.Row>
                )}
              </Table.Body>
            </Table>
          ) : (
            <EmptyState size="sm" className="px-4 py-10">
              <EmptyState.Header pattern="none">
                <EmptyState.FeaturedIcon icon={Globe04} color="gray" theme="modern" />
              </EmptyState.Header>
              <div className="flex max-w-xs flex-col items-center gap-1 text-center">
                <p className="text-md font-semibold text-primary">Nenhum domínio vinculado</p>
                <EmptyState.Description>
                  {isMaster
                    ? 'Acesse a seção de Domínios para vincular um domínio a esta empresa.'
                    : 'Esta empresa ainda não possui domínios vinculados.'}
                </EmptyState.Description>
              </div>
            </EmptyState>
          )}
        </TableCard.Root>
      </section>

      {/* Gestores — apenas para master */}
      {managers !== null && (
        <section aria-label="Gestores vinculados" className="mb-6">
          <TableCard.Root size="sm">
            <TableCard.Header
              title="Gestores vinculados"
              badge={String(managers.length)}
            />
            {managers.length > 0 ? (
              <Table aria-label="Gestores vinculados a esta empresa">
                <Table.Header>
                  <Table.Head id="mgr-name" label="Gestor" isRowHeader />
                  <Table.Head id="mgr-status" label="Situação" className="max-sm:hidden" />
                </Table.Header>
                <Table.Body items={managers}>
                  {manager => (
                    <Table.Row id={manager.userId} className="h-12">
                      <Table.Cell className="py-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="flex size-7 shrink-0 items-center justify-center rounded-full bg-bg-tertiary text-xs font-medium text-secondary"
                          >
                            {initials(manager.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium wrap-anywhere text-primary">{manager.name}</p>
                            <p className="text-xs wrap-anywhere text-tertiary">{manager.email}</p>
                          </div>
                        </div>
                      </Table.Cell>
                      <Table.Cell className="py-2 max-sm:hidden">
                        <BadgeWithDot
                          type="pill-color"
                          color={manager.active ? 'success' : 'gray'}
                          size="sm"
                        >
                          {manager.active ? 'Ativo' : 'Desativado'}
                        </BadgeWithDot>
                      </Table.Cell>
                    </Table.Row>
                  )}
                </Table.Body>
              </Table>
            ) : (
              <EmptyState size="sm" className="px-4 py-10">
                <EmptyState.Header pattern="none">
                  <EmptyState.FeaturedIcon icon={User01} color="gray" theme="modern" />
                </EmptyState.Header>
                <div className="flex max-w-xs flex-col items-center gap-1 text-center">
                  <p className="text-md font-semibold text-primary">Nenhum gestor vinculado</p>
                  <EmptyState.Description>
                    Acesse a aba Gestores para vincular um gestor a esta empresa.
                  </EmptyState.Description>
                </div>
              </EmptyState>
            )}
          </TableCard.Root>
        </section>
      )}
    </>
  )
}
