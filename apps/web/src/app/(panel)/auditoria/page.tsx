import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { AuditTrail } from '@/components/redesign/audit-trail'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'
import { auditPresentation } from '@/server/audit-presentation'
import type { Actor } from '@/server/access'
import { can } from '@/server/permissions'
import { AuditSkeleton } from './audit-skeleton'

const page = messages.pages.audit
export const metadata = { title: page.title }

export default async function Audit() {
  const actor = await requireActor()
  if (!can(actor.role, 'audit')) notFound()
  return <><PageHeading {...page} /><Suspense fallback={<AuditSkeleton />}><Events actor={actor} /></Suspense></>
}

async function Events({ actor }: { actor: Actor }) {
  const events = await auditPresentation(actor)
  if (!events) notFound()
  return <AuditTrail events={events.map(event => ({ ...event, time: event.time.toISOString() }))} />
}
