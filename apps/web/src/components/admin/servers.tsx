'use client'

import { adminMessages as copy } from '@/i18n/admin-messages'
import { AdminForm, AdminInput, AdminSection, field } from './admin-form'

const msg = copy.servers
function connectivity({ writes }: { writes?: boolean }) {
  return writes ? msg.ready : msg.readOnly
}

export function ServerRegistration() {
  return <div id="cadastro" className="scroll-mt-6">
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
  </div>
}

export function ServerConnectivity({ serverId }: { serverId: string }) {
  return (
    <AdminSection title={msg.checks}>
      <p className="text-sm text-tertiary">Verifique a comunicação com o agente e a disponibilidade de escrita no servidor.</p>
      <AdminForm label={msg.check} outline refresh={false} success={connectivity} build={() => ({ action: 'server.health', serverId })} />
    </AdminSection>
  )
}
