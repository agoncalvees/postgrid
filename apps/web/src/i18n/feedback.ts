export const feedback = {
  retry: 'Tentar novamente',
  read: {
    network: 'Sem resposta do painel. Confira a conexão de rede e tente novamente.',
    session: 'Sua sessão expirou. Entre novamente para continuar.',
    denied: 'Sua conta não tem permissão para consultar este escopo.',
    missing: 'O domínio não está disponível para esta conta ou deixou de existir no agente. Atualize a página.',
    rate: 'Muitas consultas em sequência. Aguarde alguns segundos e tente novamente.',
    invalid: 'A consulta foi recusada. Revise a busca e os filtros.',
    agent: 'O agente do servidor de e-mail não respondeu. Confira a conectividade em Servidores e tente novamente.',
    unavailable: 'O agente do servidor ou o inventário está indisponível. Tente novamente em instantes.',
  },
  write: {
    session: 'Sua sessão expirou. Nada foi alterado. Entre novamente e repita a operação.',
    denied: 'Alteração recusada: a escrita de e-mail está desabilitada nesta instalação ou sua conta não pode alterar este domínio.',
    missing: 'O domínio ou o registro não está disponível no escopo atual. Atualize a lista.',
    conflict: 'Esta operação já foi registrada com o mesmo identificador. Consulte o recibo em vez de repetir a alteração.',
    rate: 'Muitas alterações em sequência. Nada foi alterado. Aguarde alguns segundos.',
    invalid: 'O painel recusou os dados enviados. Nada foi alterado.',
  },
  readOnly: {
    title: 'Somente leitura',
    body: 'A escrita de e-mail está desabilitada nesta instalação ou para a sua conta. Consultas continuam disponíveis; alterações exigem habilitação no painel e no agente.',
  },
  scope: { label: 'Escopo', all: 'Todas as empresas da instalação', some: (count: number) => count === 1 ? '1 empresa vinculada' : `${count} empresas vinculadas` },
  writes: { enabled: 'Escrita habilitada', disabled: 'Somente leitura' },
  emptyFilter: 'Nenhum registro corresponde à busca.',
  skip: 'Pular para o conteúdo',
}
