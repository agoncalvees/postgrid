'use client'

import { Activity as ActivityIcon, Building07, ChevronDown, Globe01, HardDrive, HomeLine, LayoutAlt01, Mail01, Menu01, Server01, Shield01 } from '@untitledui/icons'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useState } from 'react'
import { Button } from '@/components/base/buttons/button'
import { BrandMark } from '@/components/brand'
import Audit from './audit'
import { ArtBoards, CompanyDetail, CompanyList, Intro, Inventory, Mail, Onboarding, ResourceRows, Unavailable, type Destination } from './content'
import { Dashboard, ProfileContent } from './dashboards'
import Editorial from './editorial'
import { companies, families, number, scenarios, stressCompany, type Family, type Scenario } from './fixtures'
import { Picker } from './picker'

const route = '/prototypes/postgrid-v3'
const globalGroups = [
  { label: 'Administração', items: [['visao', 'Visão geral', HomeLine], ['empresas', 'Empresas', Building07], ['auditoria', 'Auditoria', ActivityIcon]] },
  { label: 'Infraestrutura', items: [['inventario', 'Servidores e domínios', Server01], ['caixas', 'Caixas postais', Mail01], ['armazenamento', 'Armazenamento', HardDrive]] },
] as const
const workspaceGroups = [
  { label: 'Empresa', items: [['visao', 'Visão geral', HomeLine], ['inventario', 'Domínios', Globe01], ['caixas', 'Caixas postais', Mail01], ['armazenamento', 'Armazenamento', HardDrive]] },
  { label: 'Acessos e atividade', items: [['auditoria', 'Atividade', ActivityIcon], ['perfil', 'Segurança da conta', Shield01]] },
] as const
const stations = {
  global: [['visao', 'Administração', HomeLine], ['inventario', 'Infraestrutura', Server01]],
  workspace: [['visao', 'Empresa', HomeLine], ['auditoria', 'Acessos e atividade', Shield01]],
} as const

function choice<T extends string>(value: string | null, options: Record<T, string>, fallback: T): T {
  return value && Object.hasOwn(options, value) ? value as T : fallback
}

export function Prototype() {
  const params = useSearchParams()
  const variantIndex = ['1', '2', '3'].indexOf(params.get('v') ?? '1')
  const variant = Math.max(0, variantIndex)
  const workspace = params.get('contexto') === 'empresa'
  const scenario = choice<Scenario>(params.get('dados'), scenarios, 'populated')
  const family = choice<Family>(params.get('arte'), families, 'corte-modular')
  const groups = workspace ? workspaceGroups : globalGroups
  const requested = params.get('pagina') ?? 'visao'
  const allowedViews = new Set([...groups.flatMap(group => group.items.map(item => item[0])), 'inicio', 'arte', 'perfil', ...(workspace ? [] : ['empresa'])])
  const view = allowedViews.has(requested) ? requested : 'visao'
  const companyList = scenario === 'stress' ? [stressCompany, ...companies.slice(1)] : companies
  const company = companyList.find(item => item.id === params.get('empresa')) ?? companyList[0]
  const active = view === 'empresa' ? 'empresas' : view
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const href: Destination = (view, changes = {}) => {
    const url = new URLSearchParams(params)
    url.delete('aba')
    url.delete('etapa')
    url.set('pagina', view)
    for (const [key, value] of Object.entries(changes)) url.set(key, value)
    return route + '?' + url.toString()
  }

  const changeVariant = useCallback((index: number) => {
    const url = new URL(window.location.href)
    url.searchParams.set('v', String(index + 1))
    window.history.replaceState(null, '', url)
  }, [])

  function changeFixture(key: 'dados' | 'arte', value: string) {
    const url = new URL(window.location.href)
    url.searchParams.set(key, value)
    window.history.replaceState(null, '', url)
  }

  const accountName = workspace ? 'Renata Almeida' : 'Marina Costa'
  const contextName = workspace ? company.name : 'Administração global'
  const currentStation = groups.find(group => group.items.some(item => item[0] === active))
  const stationName = workspace ? 'Minha empresa' : 'Instalação'
  const omitRailLabels = collapsed || variant === 2

  function navItem([id, label, Icon]: readonly [string, string, typeof HomeLine]) {
    return <Link key={id} href={href(id)} className="v3-nav-link" aria-current={active === id ? 'page' : undefined}
      title={omitRailLabels ? label : undefined} onClick={() => setMobileOpen(false)}><Icon aria-hidden="true" /><span>{label}</span></Link>
  }

  const brand = <Link href={href('visao')} className="v3-logo" aria-label="Postgrid, visão geral">
    <BrandMark /><strong>Postgrid</strong>
  </Link>
  const context = <details className="v3-context" key={contextName}>
    <summary aria-label={'Trocar contexto. Atual: ' + contextName}>
      {workspace ? <Building07 aria-hidden="true" /> : <Server01 aria-hidden="true" />}
      <span>{contextName}</span><ChevronDown aria-hidden="true" />
    </summary>
    <div className="v3-context-options">
      <Link href={href('visao', { contexto: 'global' })} aria-current={!workspace ? 'true' : undefined}>Administração global</Link>
      <Link href={href('visao', { contexto: 'empresa', empresa: company.id })} aria-current={workspace ? 'true' : undefined}>{company.name}</Link>
    </div>
  </details>
  const profile = <Link href={href('perfil')} className="v3-profile" aria-label={'Perfil de ' + accountName}>
    <span className="v3-initials" aria-hidden="true">{workspace ? 'RA' : 'MC'}</span><span>{accountName}</span>
  </Link>

  let content
  switch (view) {
    case 'empresas':
      content = <><Intro title="Empresas">Organizações com domínios administrados nesta instalação.</Intro>
        {scenario === 'empty' ? <p className="v3-muted">Nenhuma empresa cadastrada.</p> : <CompanyList companies={companyList} href={href} label="Diretório de empresas" />}</>
      break
    case 'empresa':
      content = scenario === 'empty' ? <Intro title="Empresa indisponível"><Link href={href('empresas')}>Voltar para empresas</Link></Intro> :
        <CompanyDetail company={company} tab={params.get('aba') ?? 'resumo'} href={href} scenario={scenario} />
      break
    case 'auditoria':
      content = <Audit key={contextName + scenario} workspace={workspace} scenario={scenario} company={company} companies={companyList} />
      break
    case 'inventario':
      content = <Inventory workspace={workspace} company={company} scenario={scenario} href={href} />
      break
    case 'caixas':
      content = <Mail company={company} scenario={scenario} />
      break
    case 'armazenamento':
      content = <><Intro title="Armazenamento">Bytes medidos em disco pela coleta do agente.</Intro>
        {scenario === 'failure' ? <Unavailable>Leitura indisponível. O consumo atual é desconhecido.</Unavailable> :
          <ResourceRows title="Última amostra" rows={scenario === 'empty' ? [] : (workspace ? [company] : companyList).map(item => [
            item.name, number.format(item.storage) + ' GiB medidos' + (scenario === 'stress' ? ' · coleta parcial' : ''),
          ])} />}</>
      break
    case 'inicio':
      content = <Onboarding workspace={workspace} family={family} step={params.get('etapa') ?? ''} href={href} />
      break
    case 'arte':
      content = <ArtBoards />
      break
    case 'perfil':
      content = <ProfileContent workspace={workspace} company={company} />
      break
    default: {
      const dashboard = <Dashboard workspace={workspace} company={company} companies={companyList} href={href} variant={variant} scenario={scenario} family={family} />
      content = variant === 1 && scenario !== 'empty' ? <Editorial workspace={workspace} name={company.name} href={href}>{dashboard}</Editorial> : dashboard
    }
  }

  return <div className="v3" data-variant={variant + 1} data-collapsed={collapsed} data-open={mobileOpen}>
    <a className="skip-link" href="#v3-main">Pular para o conteúdo</a>
    <div className="v3-top">
      {variant === 1 && brand}
      <div className="v3-mobile-brand">{brand}</div>
      <Button className="v3-mobile-toggle" aria-label={mobileOpen ? 'Fechar navegação' : 'Abrir navegação'}
        aria-expanded={mobileOpen} aria-controls="v3-rail" color="tertiary" size="sm" iconLeading={Menu01} onPress={() => setMobileOpen(value => !value)} />
      {variant === 0 ? <div className="v3-index-mobile-context">{context}</div> :
        <div className="v3-top-context">{variant === 2 && <span>{stationName}</span>}{context}</div>}
      {variant === 1 && profile}
    </div>
    <aside className="v3-rail" id="v3-rail">
      {variant !== 1 && <div className="v3-rail-brand">{brand}{variant === 0 && <Button aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
        aria-expanded={!collapsed} color="tertiary" size="sm" iconLeading={LayoutAlt01} onPress={() => setCollapsed(value => !value)} />}</div>}
      {variant === 0 && context}
      <nav className="v3-primary" aria-label="Navegação principal">
        {variant === 2 ? <div className="v3-nav-group">
          {stations[workspace ? 'workspace' : 'global'].map(([id, label, Icon]) =>
            <Link key={id} href={href(id)} title={label} className="v3-nav-link"
              aria-current={currentStation?.label === label ? 'location' : undefined} onClick={() => setMobileOpen(false)}>
              <Icon aria-hidden="true" /><span>{label}</span>
            </Link>)}
        </div> : groups.map(group => <div key={group.label} className="v3-nav-group">
          <span className="v3-group-label">{group.label}</span>
          {group.items.map(navItem)}
        </div>)}
      </nav>
      <div className={variant === 1 ? 'v3-rail-mobile-profile' : 'v3-rail-profile'}>{profile}</div>
    </aside>
    <div className="v3-area">
      {variant === 2 && currentStation && <nav className="v3-station-strip" aria-label={'Área: ' + currentStation.label}>
        {currentStation.items.map(([id, label]) => <Link key={id} href={href(id)} aria-current={active === id ? 'page' : undefined}>{label}</Link>)}
      </nav>}
      <main className="v3-main" id="v3-main" tabIndex={-1} key={variant + view + contextName}>
        {content}
      </main>
    </div>
    <div className="v3-lab" aria-label="Controles do laboratório">
      <strong>Laboratório V3</strong><span>Dados fictícios</span>
      <Link href={href('inicio')}>Ver configuração inicial</Link>
      <Link href={href('arte')}>Comparar pranchas</Link>
      <label><span>Estado</span><select aria-label="Dados de demonstração" value={scenario} onChange={event => changeFixture('dados', event.target.value)}>
        {Object.entries(scenarios).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      {view === 'inicio' || (view === 'visao' && scenario === 'empty') ? <label><span>Ilustração</span><select aria-label="Direção de ilustração" value={family} onChange={event => changeFixture('arte', event.target.value)}>
        {Object.entries(families).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label> : null}
    </div>
    <Picker variant={variant} onChange={changeVariant} />
  </div>
}
