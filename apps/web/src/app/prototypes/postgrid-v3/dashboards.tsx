import Link from 'next/link'
import { ArrowRight, Building07, Globe01, HardDrive, Mail01, Server01 } from '@untitledui/icons'
import { Button } from '@/components/base/buttons/button'
import { Activity, CompanyList, Intro, Metrics, Onboarding, ReadOnly, ResourceRows, Unavailable, type Destination } from './content'
import { number, type Company, type Family, type Scenario } from './fixtures'

interface DashboardProps {
  company: Company
  companies: Company[]
  scenario: Scenario
  workspace: boolean
  family: Family
  href: Destination
}

export function Dashboard({ company, companies, scenario, workspace, family, href, variant }: DashboardProps & { variant: number }) {
  if (scenario === 'empty') return <Onboarding workspace={workspace} family={family} step="" href={href} />

  const failed = scenario === 'failure'
  const stress = scenario === 'stress'
  const title = workspace ? company.name : 'Visão geral da instalação'
  const description = workspace ? 'Domínios, contas e acessos da sua empresa.' : 'Empresas atendidas e recursos de e-mail sob administração.'
  const action = <Button size="sm" color="secondary" href={href(workspace ? 'caixas' : 'empresas')} iconTrailing={ArrowRight}>
    {workspace ? 'Ver caixas postais' : 'Ver empresas'}
  </Button>

  const metrics = <Metrics values={workspace ? [
    [number.format(company.domains.length), 'Domínios vinculados'],
    [failed ? 'Indisponível' : number.format(company.mailboxes), 'Caixas postais'],
    [failed ? 'Indisponível' : number.format(company.storage) + ' GiB', stress ? 'Uso medido · amostra parcial' : 'Uso medido em disco'],
  ] : [
    [number.format(companies.length), 'Empresas'],
    [number.format(companies.flatMap(item => item.domains).length), 'Domínios vinculados'],
    [failed ? 'Indisponível' : '2 de 2', 'Agentes que responderam'],
  ]} />

  const inventory = workspace
    ? <ResourceRows title="Domínios da empresa" rows={company.domains.map(domain => [domain, 'Vinculado'])} />
    : <CompanyList companies={companies} href={href} />

  const signals = <Activity workspace={workspace} company={company} href={href} />
  const servers = !workspace && !failed && <div className="v3-server-list"><ResourceRows title="Servidores verificados" rows={[
    ['smtp-lab-01', 'Respondeu à última verificação'], ['smtp-lab-02', 'Respondeu à última verificação'],
  ]} /></div>
  const tasks = workspace && <div className="v3-workspace-actions">
    <Button size="sm" color="secondary" href={href('inventario')} iconLeading={Globe01}>Consultar domínios</Button>
    <Button size="sm" color="tertiary" href={href('perfil')} iconTrailing={ArrowRight}>Segurança da conta</Button>
  </div>
  if (variant === 2) return <>
    <Intro title={workspace ? 'Administração de e-mail' : 'Operação da instalação'}>{workspace ? company.name : description}</Intro>
    <StationGrid workspace={workspace} href={href} failed={failed} />
    {workspace && <ReadOnly />}
    <div className="v3-dashboard-grid v3-station-data">{inventory}<div>{metrics}{signals}</div></div>{servers}
  </>

  const operationalStatus = failed && <Unavailable>O inventário administrativo está disponível. A última consulta ao agente falhou.</Unavailable>
  if (variant === 1) {
    return <>
      {operationalStatus}
      {workspace && <ReadOnly />}
      {tasks}
      <div className="v3-dashboard-grid v3-editorial-data"><div>{inventory}</div><div>{metrics}{signals}</div></div>{servers}
    </>
  }

  return <>
    <Intro title={title} action={action}>{description}</Intro>
    {operationalStatus}
    {workspace && <ReadOnly />}
    {metrics}
    <div className="v3-dashboard-grid">{inventory}{signals}</div>
    {servers}
  </>
}

function StationGrid({ workspace, href, failed }: { workspace: boolean, href: Destination, failed: boolean }) {
  const stations = workspace ? [
    ['inventario', 'Domínios', 'Confira seus domínios vinculados', Globe01],
    ['caixas', 'Caixas postais', 'Consulte as contas da empresa', Mail01],
    ['armazenamento', 'Armazenamento', 'Consulte a coleta em disco', HardDrive],
  ] as const : [
    ['inventario', 'Infraestrutura', failed ? 'Consulta aos agentes indisponível' : '2 agentes responderam à última verificação', Server01],
    ['empresas', 'Empresas', 'Diretório e responsáveis', Building07],
    ['auditoria', 'Auditoria', 'Histórico da instalação', HardDrive],
  ] as const
  return <div className="v3-station-grid">{stations.map(([route, title, description, Icon]) => <Link key={route} href={href(route)}>
    <Icon aria-hidden="true" /><strong>{title}</strong><span>{description}</span><ArrowRight aria-hidden="true" />
  </Link>)}</div>
}

export function ProfileContent({ workspace, company }: { workspace: boolean, company: Company }) {
  return <>
    <Intro title={workspace ? 'Segurança da conta' : 'Perfil da conta'}>
      {workspace ? 'Você está na área de ' + company.name + '.' : 'Conta usada no laboratório da instalação.'}
    </Intro>
    <ResourceRows title="Identificação" rows={[[workspace ? 'Renata Almeida' : 'Marina Costa', 'Nome'], [workspace ? 'Gestora da empresa' : 'Administração global', 'Escopo de demonstração']]} />
  </>
}
