'use client'

import { ChevronDown, ChevronRight, Copy01, SearchLg } from '@untitledui/icons'
import { Fragment, useId, useState, useSyncExternalStore } from 'react'
import { BadgeWithDot } from '@/components/base/badges/badges'
import { ButtonUtility } from '@/components/base/buttons/button-utility'
import { Input } from '@/components/base/input/input'
import { auditActionLabel, auditOutcome, auditResourceLabel } from '@/i18n/audit'
import { normalize, paginate, TablePagination } from './table-pagination'

type Event = {
  id: string; time: string; action: string; actor: string; target: string; result: string
  actorName: string | null; resourceName: string | null
}

const subscribe = () => () => {}
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const serverZone = () => 'UTC'
const unknownActor = 'Responsável não identificado'
const unknownResource = 'Identificação indisponível'

function DateLabel({ time, zone }: { time: string; zone: string }) {
  const date = new Date(time)
  const localTime = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: zone,
  }).format(date)
  return <time dateTime={time} title={zone} className="text-sm tabular-nums">{localTime}</time>
}

function Details({ event, zone }: { event: Event; zone: string }) {
  const [copyStatus, setCopyStatus] = useState('')
  const fields: [string, string][] = [
    ['ID do evento', event.id], ['Código da ação', event.action], ['ID do responsável', event.actor],
    ['Referência do recurso', event.target], ['Resultado original', event.result], ['Data e hora (UTC)', event.time],
  ]

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopyStatus(label + ' copiado.')
    } catch {
      setCopyStatus('Selecione o valor para copiá-lo.')
    }
  }

  return <>
    <p className="font-semibold text-primary">{auditActionLabel(event.action, event.result)}</p>
    <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-3 text-sm">
      <div><dt className="text-tertiary">Responsável</dt><dd className="mt-1 wrap-anywhere">{event.actorName ?? unknownActor}</dd></div>
      <div><dt className="text-tertiary">{auditResourceLabel(event.action)}</dt><dd className="mt-1 wrap-anywhere">{event.resourceName ?? unknownResource}</dd></div>
      <div><dt className="text-tertiary">Resultado</dt><dd className="mt-1">{auditOutcome(event.result).label}</dd></div>
      <div><dt className="text-tertiary">Data e hora local</dt><dd className="mt-1"><DateLabel time={event.time} zone={zone} /></dd></div>
    </dl>
    <details className="mt-4 border-t border-secondary pt-3">
      <summary className="w-fit cursor-pointer rounded text-sm font-semibold text-brand-secondary outline-focus-ring focus-visible:outline-2">Detalhes técnicos</summary>
      <dl className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-x-6 gap-y-3 text-sm">
        {fields.map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-tertiary">{label}</dt>
          <dd className="flex min-w-0 items-center gap-2">
            <code className="min-w-0 wrap-anywhere text-xs text-primary">{value || 'Não registrado'}</code>
            {value && <ButtonUtility icon={Copy01} size="xs" color="tertiary" tooltip={'Copiar ' + label.toLowerCase()}
              onPress={() => void copy(label, value)} className="shrink-0" />}
          </dd>
        </div>)}
      </dl>
      <p role="status" className="mt-1 text-xs text-tertiary">{copyStatus}</p>
    </details>
  </>
}

export function AuditTrail({ events }: { events: Event[] }) {
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState(1)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const zone = useSyncExternalStore(subscribe, browserZone, serverZone)
  const id = useId()
  const term = normalize(query.trim())
  const matches = term ? events.filter(event => normalize([
    auditActionLabel(event.action, event.result), event.actorName, event.resourceName, auditOutcome(event.result).label,
  ].join(' ')).includes(term)) : events
  const { rows, current: page, total } = paginate(matches, current, 10)

  return <section aria-labelledby="audit-list-title">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-secondary pb-4">
      <div>
        <h2 id="audit-list-title" className="text-lg font-semibold text-primary">Eventos registrados</h2>
        <p className="mt-0.5 text-sm text-tertiary">Até 100 eventos, do mais recente ao mais antigo.</p>
      </div>
      {events.length > 0 && <Input value={query} onChange={value => { setQuery(value); setCurrent(1); setExpandedId(null) }}
        label="Buscar na auditoria" placeholder="Ação, pessoa ou recurso" icon={SearchLg} type="search" size="sm" className="w-full sm:w-72" />}
    </header>

    {rows.length > 0 ? <>
      <table aria-label="Eventos de auditoria" className="pg-audit-table w-full table-fixed border-collapse text-left">
        <thead className="bg-secondary_subtle text-xs text-tertiary">
          <tr>
            <th scope="col" className="w-[65%] px-2 py-3 font-semibold lg:w-[33%] lg:px-3">Evento</th>
            <th scope="col" className="hidden w-[19%] px-3 py-3 font-semibold lg:table-cell">Responsável</th>
            <th scope="col" className="hidden w-[18%] px-3 py-3 font-semibold lg:table-cell">Recurso</th>
            <th scope="col" className="w-[35%] px-1 py-3 font-semibold lg:w-[14%] lg:px-3">Resultado</th>
            <th scope="col" className="hidden w-[16%] px-3 py-3 font-semibold lg:table-cell">Data e hora</th>
          </tr>
        </thead>
        <tbody>{rows.map(event => {
          const expanded = expandedId === event.id
          const controlsId = id + '-' + event.id
          const action = auditActionLabel(event.action, event.result)
          const outcome = auditOutcome(event.result)
          return <Fragment key={event.id}>
            <tr className="border-b border-secondary hover:bg-secondary_subtle data-[open=true]:bg-secondary_subtle" data-open={expanded}>
              <th scope="row" className="px-1 py-2 lg:px-2">
                <div className="flex min-w-0 items-center gap-1">
                  <ButtonUtility icon={expanded ? ChevronDown : ChevronRight} size="sm" color="tertiary"
                    tooltip={expanded ? 'Fechar detalhes do evento' : 'Ver detalhes do evento'}
                    aria-expanded={expanded} aria-controls={controlsId}
                    onPress={() => setExpandedId(expanded ? null : event.id)} className="min-h-9 min-w-9 shrink-0" />
                  <span className="wrap-anywhere text-sm font-semibold text-primary">{action}</span>
                </div>
              </th>
              <td className="hidden wrap-anywhere px-3 py-2 text-sm lg:table-cell">{event.actorName ?? unknownActor}</td>
              <td className="hidden wrap-anywhere px-3 py-2 text-sm lg:table-cell">{event.resourceName ?? unknownResource}</td>
              <td className="wrap-anywhere px-1 py-2 text-xs lg:px-3">
                <BadgeWithDot type="modern" color={outcome.color} size="sm" className="max-w-full whitespace-normal">{outcome.label}</BadgeWithDot>
              </td>
              <td className="hidden px-3 py-2 lg:table-cell"><DateLabel time={event.time} zone={zone} /></td>
            </tr>
            <tr hidden={!expanded} className="border-b border-secondary bg-secondary_subtle">
              <td colSpan={5} className="px-3 py-4 sm:px-5">
                <div id={controlsId} role="region" aria-label={'Detalhes de ' + action}>
                  {expanded && <Details event={event} zone={zone} />}
                </div>
              </td>
            </tr>
          </Fragment>
        })}</tbody>
      </table>
      <TablePagination page={page} total={total} count={matches.length} onPageChange={next => { setCurrent(next); setExpandedId(null) }} />
    </> : <p className="py-6 text-sm text-tertiary" role="status">{term ? 'Nenhum evento encontrado.' : 'Ainda não há eventos registrados.'}</p>}
  </section>
}
