import type { ReactNode } from 'react'
import { ArrowRight } from '@untitledui/icons'
import { Button } from '@/components/base/buttons/button'
import type { Destination } from './content'

export default function Editorial({ workspace, name, href, children }: {
  workspace: boolean, name: string, href: Destination, children: ReactNode,
}) {
  return <>
    <header className="v3-editorial-lead">
      <h1>{workspace ? 'Administre o e-mail da sua empresa' : 'Empresas em operação'}</h1>
      <div>
        <p>{workspace ? name : 'Consulte o inventário das empresas e acompanhe a atividade da instalação.'}</p>
        <Button href={href(workspace ? 'caixas' : 'empresas')} size="sm" color="primary" iconTrailing={ArrowRight}>
          {workspace ? 'Consultar caixas postais' : 'Abrir diretório'}
        </Button>
      </div>
    </header>
    {children}
  </>
}
