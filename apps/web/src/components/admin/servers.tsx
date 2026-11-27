'use client'

import { adminMessages as copy } from '@/i18n/admin-messages'
import { AdminForm, AdminInput, AdminSection, field, type Choice } from './admin-form'

const msg = copy.servers
function connectivity({ writes }: { writes?: boolean }) {
  return writes ? msg.ready : msg.readOnly
}

export function ServerAdministration({ servers }: { servers: Choice[] }) {
  return <>
    <AdminSection title={msg.title}>
      <p className="text-sm text-[var(--muted)]">{msg.originHint}</p>
      <AdminForm label={msg.add} reset success={connectivity} build={data => ({ action: 'server.create',
        name: field(data, 'name'), agentUrl: field(data, 'agentUrl'), certificatePin: field(data, 'certificatePin'),
      })}>
        <AdminInput label={copy.name} name="name" required maxLength={120} />
        <AdminInput label={msg.origin} name="agentUrl" placeholder="https://agente.test:8443" type="url" required maxLength={300} />
        <AdminInput label={msg.pin} name="certificatePin" required pattern="[a-fA-F0-9]{64}" minLength={64} maxLength={64} />
      </AdminForm>
    </AdminSection>
    <AdminSection title={msg.checks}>
      {servers.length === 0 ? <p className="text-sm text-[var(--muted)]">{msg.empty}</p> : <ul>
        {servers.map(server => <li key={server.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-[var(--line)] py-3">
          <span className="pt-1 font-semibold">{server.name}</span>
          <AdminForm label={msg.check} outline refresh={false} success={connectivity} build={() => ({ action: 'server.health', serverId: server.id })} />
        </li>)}
      </ul>}
    </AdminSection>
  </>
}
