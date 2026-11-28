export const scenarios = {
  populated: 'Dados de demonstração',
  empty: 'Sem recursos',
  failure: 'Coleta indisponível',
  stress: 'Dados extremos',
} as const

export type Scenario = keyof typeof scenarios

export const families = {
  'corte-modular': 'Corte modular',
  'camadas-axonometricas': 'Camadas axonométricas',
} as const

export type Family = keyof typeof families

export const companies = [
  { id: 'orbe', mark: 'OR', name: 'Orbe Engenharia', domains: ['orbe.example', 'projetos.orbe.example'], mailboxes: 48, storage: 92, server: 'smtp-lab-01' },
  { id: 'linha', mark: 'LI', name: 'Linha Pesquisa', domains: ['linha.example'], mailboxes: 26, storage: 41, server: 'smtp-lab-02' },
  { id: 'cais', mark: 'CA', name: 'Cais Logística', domains: ['cais.example'], mailboxes: 12, storage: 18, server: 'smtp-lab-01' },
]

export type Company = typeof companies[number]

export const stressCompany: Company = {
  ...companies[0],
  mark: 'IH',
  name: 'Instituto Horizonte de Engenharia, Pesquisa Aplicada e Cooperação Internacional São Luís–Łódź',
  domains: ['centro-internacional-de-pesquisa-e-engenharia-aplicada.instituto-horizonte.example', 'projetos.orbe.example'],
  mailboxes: 12840,
  storage: 82941,
}

export const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Fortaleza' })
export const number = new Intl.NumberFormat('pt-BR')

export const activity = [
  { action: 'Domínio vinculado', scope: 'Orbe Engenharia', time: '09:42' },
  { action: 'Caixa postal criada', scope: 'Linha Pesquisa', time: '09:15' },
  { action: 'Gestor convidado', scope: 'Cais Logística', time: '08:37' },
]
