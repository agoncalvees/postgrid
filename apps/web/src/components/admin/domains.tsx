'use client'

import Link from 'next/link'
import { useState } from 'react'
import { adminMessages as copy } from '@/i18n/admin-messages'
import type { AgentDomains } from '@/lib/admin-contract'
import { AdminForm, AdminSection, AdminSelect, field, type Choice } from './admin-form'

type Binding = { serverId: string; legacyId: number; name: string; companyId: string }
const msg = copy.domains

export function DomainAdministration({ servers, companies, bindings }: { servers: Choice[]; companies: Choice[]; bindings: Binding[] }) {
  const [discovery, setDiscovery] = useState<{ serverId: string; items: AgentDomains }>()
  const serverNames = new Map(servers.map(server => [server.id, server.name]))
  const companyNames = new Map(companies.map(company => [company.id, company.name]))
  const current = new Map(bindings.map(item => [`${item.serverId}/${item.legacyId}`, item.companyId]))
  return <>
    <div id="descoberta" className="scroll-mt-6">
      <AdminSection title={msg.title}>
        {servers.length === 0 ? <p className="text-sm text-tertiary">
          {msg.noServers} <Link className="table-link underline underline-offset-2" href="/servidores#cadastro">Cadastrar servidor</Link>
        </p> : <AdminForm label={msg.discovery} refresh={false}
          build={data => ({ action: 'server.discover', serverId: field(data, 'serverId') })}
          onDone={(data, command) => {
            if (command.action === 'server.discover') setDiscovery({ serverId: command.serverId, items: data.items ?? [] })
          }}>
          <AdminSelect name="serverId" label={msg.server} choices={servers} placeholder={msg.chooseServer} />
        </AdminForm>}
        {discovery && <div>
          <h3 className="mb-2 text-lg wrap-anywhere">{serverNames.get(discovery.serverId)}</h3>
          {discovery.items.length === 0 && <p className="text-sm text-[var(--muted)]">{msg.empty}</p>}
          {discovery.items.length > 0 && companies.length === 0 && <p className="text-sm text-[var(--muted)]">{msg.noCompanies}</p>}
          <ul>
            {discovery.items.map(item => {
              const key = `${discovery.serverId}/${item.id}`
              const linked = current.get(key)
              const available = companies.filter(company => company.id !== linked)
              return <li key={key} className="flex flex-wrap items-end justify-between gap-3 border-t border-[var(--line)] py-3">
                <div className="min-w-0">
                  <p className="font-semibold wrap-anywhere">{item.name}</p>
                  <p className="text-sm text-[var(--muted)]">{linked ? companyNames.get(linked) : msg.unlinked}</p>
                </div>
                {available.length > 0 && <AdminForm label={linked ? msg.transfer : msg.link} outline reset
                  confirm={linked ? msg.confirmTransfer : undefined} build={data => ({ action: 'domain.link', serverId: discovery.serverId,
                    legacyId: item.id, domainName: item.name, companyId: field(data, 'companyId'), previousCompanyId: linked ?? null })}>
                  <AdminSelect name="companyId" label={copy.company} choices={available} placeholder={copy.chooseCompany} />
                </AdminForm>}
              </li>
            })}
          </ul>
        </div>}
      </AdminSection>
    </div>
    {bindings.length > 0 && <div id="vinculos" className="scroll-mt-6">
      <AdminSection title={msg.current}>
        <ul>
          {bindings.map(item => <li key={`${item.serverId}/${item.legacyId}`} className="flex flex-wrap items-start justify-between gap-3 border-t border-[var(--line)] py-3">
            <div className="min-w-0">
              <p className="font-semibold wrap-anywhere">{item.name}</p>
              <p className="text-sm wrap-anywhere text-tertiary">{serverNames.get(item.serverId)} · {companyNames.get(item.companyId)}</p>
            </div>
            <AdminForm label={msg.unlink} outline confirm={msg.confirmUnlink}
              build={() => ({ action: 'domain.unlink', serverId: item.serverId, legacyId: item.legacyId, companyId: item.companyId })} />
          </li>)}
        </ul>
      </AdminSection>
    </div>}
  </>
}
