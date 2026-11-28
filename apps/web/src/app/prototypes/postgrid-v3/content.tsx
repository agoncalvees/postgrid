import Link from 'next/link'
import NextImage from 'next/image'
import { AlertCircle, ArrowRight, ArrowUpRight, Building07, Lock01, Server01 } from '@untitledui/icons'
import type { ReactNode } from 'react'
import { Button } from '@/components/base/buttons/button'
import { activity, families, number, type Company, type Family, type Scenario } from './fixtures'

export type Destination = (view: string, changes?: Record<string, string>) => string

const imagePath = '/images/postgrid/v3/'
const artwork = Object.keys(families) as Family[]
const artConcepts = [
  ['infraestrutura', 'Infraestrutura de e-mail', 'Um canal atravessa módulos de distribuição e se divide em saídas alinhadas.'],
  ['organizacao', 'Organização corporativa', 'Compartimentos separados compartilham uma estrutura modular.'],
  ['seguranca', 'Identidade e acesso', 'Uma peça de acesso se alinha às aberturas de uma estrutura seletiva.'],
] as const

export function Intro({ title, children, action }: { title: string, children?: ReactNode, action?: ReactNode }) {
  return <header className="v3-intro">
    <div><h1>{title}</h1>{children && <p>{children}</p>}</div>
    {action}
  </header>
}

export function CompanyList({ companies, href, label = 'Empresas administradas' }: {
  companies: Company[], href: Destination, label?: string,
}) {
  return <section className="v3-ledger" aria-label={label}>
    <div className="v3-section-head"><h2>{label}</h2><span>{companies.length} no inventário</span></div>
    <ul className="v3-records">
      {companies.map(company => <li key={company.id}>
        <Link className="v3-record" href={href('empresa', { empresa: company.id, aba: 'resumo' })}>
          <span className="v3-initials" aria-hidden="true">{company.mark}</span>
          <span><strong>{company.name}</strong><small>{company.domains[0]}</small></span>
          <small className="v3-record-count">{number.format(company.mailboxes)} caixas</small>
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </li>)}
    </ul>
  </section>
}

export function CompanyDetail({ company, tab, href, scenario }: {
  company: Company, tab: string, href: Destination, scenario: Scenario,
}) {
  return <>
    <nav className="v3-crumb" aria-label="Caminho"><Link href={href('empresas')}>Empresas</Link><span aria-hidden="true">/</span><span>{company.name}</span></nav>
    <Intro title={company.name} action={<Button href={href('visao', { contexto: 'empresa', empresa: company.id })} size="sm" color="secondary" iconTrailing={ArrowUpRight}>Ver área da empresa</Button>}>
      {company.domains[0]}
    </Intro>
    <nav className="v3-local" aria-label="Detalhes da empresa">
      {[['resumo', 'Visão geral'], ['dominios', 'Domínios'], ['gestores', 'Gestores']].map(([id, label]) =>
        <Link key={id} href={href('empresa', { aba: id, empresa: company.id })} aria-current={tab === id ? 'page' : undefined}>{label}</Link>)}
    </nav>
    {tab === 'dominios' ? <ResourceRows title="Domínios vinculados" rows={company.domains.map(domain => [domain, 'Vinculado'])} /> :
      tab === 'gestores' ? <ResourceRows title="Gestores da empresa" rows={[
        [scenario === 'stress' ? 'Aleksandra Bernadete Wiśniewska-Kowalczyk de Almeida' : 'Renata Almeida', 'Gestora'],
        [scenario === 'stress' ? 'administracao.infraestrutura.regional@centro-internacional-de-pesquisa-e-engenharia-aplicada.instituto-horizonte.example' : 'renata@' + company.domains[0], 'Conta de gestão'],
      ]} /> : <div className="v3-dashboard-grid">
      <ResourceRows title="Identificação" rows={[[company.id, 'Identificador da empresa'], [company.domains[0], 'Domínio principal']]} />
      <div><Metrics values={[[number.format(company.domains.length), 'Domínios'], [number.format(company.mailboxes), 'Caixas postais']]} />
        <Link className="v3-text-link" href={href('auditoria', { contexto: 'empresa', empresa: company.id })}>Abrir atividade da empresa <ArrowRight aria-hidden="true" /></Link>
      </div>
    </div>}
  </>
}

export function Metrics({ values }: { values: [string, string][] }) {
  return <dl className="v3-metrics">{values.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

export function ResourceRows({ title, rows }: { title: string, rows: [string, string][] }) {
  return <section className="v3-ledger"><div className="v3-section-head"><h2>{title}</h2></div>
    {rows.length ? <dl className="v3-resources">{rows.map(([value, label]) => <div key={value + label}><dt>{value}</dt><dd>{label}</dd></div>)}</dl> :
      <p className="v3-muted py-4">Nenhum recurso encontrado.</p>}
  </section>
}

export function Activity({ workspace, company, href }: { workspace: boolean, company: Company, href: Destination }) {
  const events = workspace ? [{ action: 'Domínio vinculado', scope: company.domains[0], time: '09:42' }] : activity
  return <section className="v3-ledger" aria-label="Atividade recente">
    <div className="v3-section-head"><h2>Atividade recente</h2></div>
    <ul className="v3-activity">{events.map(event => <li key={event.time}>
      <time>{event.time}</time><span><strong>{event.action}</strong><small>{event.scope}</small></span>
    </li>)}</ul>
    <Link className="v3-text-link" href={href('auditoria')}>{workspace ? 'Abrir atividade' : 'Abrir auditoria'} <ArrowRight aria-hidden="true" /></Link>
  </section>
}

export function ReadOnly() {
  return <div className="v3-readonly"><Lock01 aria-hidden="true" /><span><strong>Somente leitura.</strong> A criação e a alteração de contas estão desativadas neste cenário.</span></div>
}

export function Unavailable({ children }: { children: ReactNode }) {
  return <p className="v3-notice" role="status"><AlertCircle aria-hidden="true" /><span>{children}</span></p>
}

export function Onboarding({ workspace, family, step, href }: {
  workspace: boolean, family: Family, step: string, href: Destination,
}) {
  const title = workspace ? 'Prepare o e-mail da sua empresa' : 'Conecte o primeiro servidor'
  return <>
    <Intro title={title} />
    <section className="v3-onboarding">
      <div>
        <h2>{workspace ? 'Vincule um domínio' : 'Prepare a conexão do agente'}</h2>
        <p>{workspace ? 'Confira os domínios disponíveis para a sua empresa. Um domínio vinculado é necessário para administrar caixas e aliases.' :
          'A instalação precisa de um agente autorizado para consultar domínios, caixas postais e armazenamento.'}</p>
        {step === 'requisitos' ? <ol className="v3-requirements">
          {workspace ? <><li>Confirme o domínio com o responsável pela instalação.</li><li>Confira a vinculação na área de domínios.</li></> :
            <><li>Confirme o endereço aprovado para o agente.</li><li>Prepare os certificados da instalação para autenticação mútua.</li><li>Valide a conexão antes de vincular os domínios.</li></>}
        </ol> : <Button href={href('inicio', { etapa: 'requisitos' })} size="md" color="primary" iconTrailing={ArrowRight}>Ver requisitos</Button>}
      </div>
      <NextImage alt="" src={imagePath + family + (workspace ? '-organizacao.webp' : '-infraestrutura.webp')} width={560} height={560} priority />
    </section>
  </>
}

export function ArtBoards() {
  return <>
    <Intro title="Swiss Technical">Duas leituras da grade do Postgrid, em corte frontal e em camadas.</Intro>
    <div className="v3-boards">{artwork.map(family => <figure key={family}>
      <figcaption>{families[family]}</figcaption>
      <ul className="v3-art-grid">{artConcepts.map(([key, label, alt]) => <li key={key}>
        <NextImage src={imagePath + family + '-' + key + '.webp'} alt={alt} width={560} height={560} sizes="(max-width: 540px) 92vw, 30vw" />
        <span>{label}</span>
      </li>)}</ul>
    </figure>)}</div>
  </>
}

export function Inventory({ workspace, company, scenario, href }: {
  workspace: boolean, company: Company, scenario: Scenario, href: Destination,
}) {
  const rows: [string, string][] = workspace ? company.domains.map(domain => [domain, 'Vinculado']) :
    [['smtp-lab-01', 'Respondeu à última verificação'], ['smtp-lab-02', 'Respondeu à última verificação']]
  return <>
    <Intro title={workspace ? 'Domínios da empresa' : 'Infraestrutura de e-mail'} />
    {scenario === 'failure' ? <Unavailable>A consulta falhou. A situação dos recursos está indisponível.</Unavailable> :
      scenario === 'empty' ? <Button iconLeading={workspace ? Building07 : Server01} color="primary" href={href('inicio')}>Abrir configuração inicial</Button> :
        <ResourceRows title={workspace ? 'Domínios vinculados' : 'Servidores verificados'} rows={rows} />}
  </>
}

export function Mail({ company, scenario }: { company: Company, scenario: Scenario }) {
  const domain = company.domains[0]
  return <><Intro title="Caixas postais" /><ReadOnly />
    {scenario === 'failure' ? <Unavailable>O inventário de caixas postais está indisponível.</Unavailable> :
      <ResourceRows title="Contas do domínio" rows={scenario === 'empty' ? [] : [
        [(scenario === 'stress' ? 'departamento.internacional.de.engenharia.e.pesquisa.aplicada@' : 'equipe@') + domain, 'Ativa'],
        ['financeiro@' + domain, 'Ativa'],
        ['recepcao@' + domain, 'Suspensa'],
      ]} />}
  </>
}
