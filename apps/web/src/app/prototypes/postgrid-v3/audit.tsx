'use client'

import { ChevronDown, ChevronRight } from '@untitledui/icons'
import { Fragment, useId, useState } from 'react'
import { Button } from '@/components/base/buttons/button'
import { Intro, Unavailable } from './content'
import { date, type Company, type Scenario } from './fixtures'

export interface AuditProps {
  workspace: boolean
  scenario: Scenario
  company: Company
  companies: Company[]
}

const actions = [
  { title: 'Domínio vinculado', code: 'admin.domain.bind', description: 'O domínio foi incluído no escopo da empresa.', result: 'Concluído' },
  { title: 'Caixa postal criada', code: 'mailbox.create', description: 'A criação da conta foi confirmada pelo agente.', result: 'Concluído' },
  { title: 'Consulta de caixas indisponível', code: 'mailboxes.read', description: 'O agente não respondeu à consulta de caixas postais.', result: 'Indisponível' },
  { title: 'Alteração de alias negada', code: 'alias.update', description: 'A tentativa de alteração foi recusada.', result: 'Negado' },
]

export default function Audit({ workspace, scenario, company, companies }: AuditProps) {
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set())
  const id = useId()
  const scope = workspace ? [company] : companies
  const eventCount = scenario === 'stress' ? 40 : 4

  function toggle(index: number) {
    setExpanded(previous => {
      const next = new Set(previous)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  return <>
    <Intro title={workspace ? 'Atividade' : 'Auditoria'}>
      {workspace ? 'Eventos relacionados a ' + company.name + '.' : 'Eventos administrativos e operações de e-mail da instalação.'}
    </Intro>
    {scenario === 'empty' ? <p className="v3-muted" role="status">Nenhum evento registrado neste cenário.</p> :
      scenario === 'failure' ? <Unavailable>O histórico está indisponível. Selecione outro estado no laboratório para continuar.</Unavailable> :
        <table className="v3-audit">
          <caption className="sr-only">{eventCount} eventos. Horários de Brasília.</caption>
          <thead><tr><th scope="col">Evento</th><th className="v3-audit-secondary" scope="col">Responsável</th>
            <th scope="col">Resultado</th><th className="v3-audit-secondary" scope="col">Data e hora<br /><small>Horário de Brasília</small></th></tr></thead>
          <tbody>{Array.from({ length: eventCount }, (_, index) => {
            const event = actions[index % actions.length]
            const owner = scope[index % scope.length]
            const domain = owner.domains[0]
            const actor = (scenario === 'stress' && index % 3 === 0 ? 'departamento.internacional.de.engenharia.e.pesquisa.aplicada@' : 'gestao@') + domain
            const resource = index % actions.length === 0 ? domain : 'operacoes@' + domain
            const timestamp = new Date(Date.UTC(2026, 10, 28, 13, 42 - index * 4)).toISOString()
            const at = date.format(new Date(timestamp))
            const open = expanded.has(index)
            const detailId = id + '-detail-' + index
            const triggerId = id + '-trigger-' + index

            return <Fragment key={index}>
              <tr data-expanded={open ? '' : undefined}>
                <th scope="row"><Button id={triggerId} className="v3-audit-trigger" color="tertiary" size="sm"
                  aria-label={'Detalhes do evento: ' + event.title + ', ' + at}
                  aria-expanded={open} aria-controls={detailId} onPress={() => toggle(index)}
                  iconLeading={open ? ChevronDown : ChevronRight}>
                  {event.title}</Button></th>
                <td className="v3-audit-secondary">{actor}</td>
                <td><span className="v3-outcome" data-tone={event.result}>{event.result}</span></td>
                <td className="v3-audit-secondary"><time dateTime={timestamp}>{at}</time></td>
              </tr>
              <tr hidden={!open} className="v3-audit-detail"><td colSpan={4}>
                <div id={detailId} role="region" aria-labelledby={triggerId}>
                  <p>{event.description}</p>
                  <dl>
                    <div><dt>Responsável</dt><dd>{actor}</dd></div><div><dt>Recurso</dt><dd>{resource}</dd></div>
                    <div><dt>Resultado</dt><dd>{event.result}</dd></div><div><dt>Horário de Brasília</dt><dd><time dateTime={timestamp}>{at}</time></dd></div>
                  </dl>
                  {!workspace && <details className="v3-technical">
                    <summary>Detalhes técnicos</summary><dl>
                      <div><dt>Identificador do evento</dt><dd><code>{'evento-lab-' + (index + 1)}</code></dd></div>
                      <div><dt>Ação original</dt><dd><code>{event.code}</code></dd></div>
                      <div><dt>Servidor do laboratório</dt><dd><code>{owner.server}</code></dd></div>
                      <div><dt>Data original em UTC</dt><dd><code>{timestamp}</code></dd></div>
                    </dl>
                  </details>}
                </div>
              </td></tr>
            </Fragment>
          })}</tbody>
        </table>}
  </>
}
