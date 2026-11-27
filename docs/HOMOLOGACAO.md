# Homologação presencial de 30/11/2026

Este roteiro é para segunda-feira, 30/11/2026, com os responsáveis pela infraestrutura, pelo e-mail e pelo Postgrid. Use a release identificada por commit e digests e registre versão, evidência, responsável, horário e aprovação em cada etapa. Consulte o [status de desenvolvimento](../STATUS.md) para as evidências já produzidas. Os itens seguintes aguardam validação no ambiente presencial.

## 1. Verificações somente leitura

- [ ] Confirme autorização para o host, período, observações permitidas e responsáveis. Registre os contatos para escalonamento e o ponto de retorno.
- [ ] Execute o preflight abaixo e registre apenas seu resumo. Ele consulta o sistema, valores selecionados e metadados MariaDB pelo socket. Um resultado `REVISAR` exige avaliação antes de prosseguir. Em implantação Roundcube a partir de código, informe `--roundcube-root` com o caminho local. Use `--db-socket` e `--db-user` apenas quando o DBA precisar indicar outra identidade autenticada pelo socket.
- [ ] Confirme Debian 13 AMD64, Postfix 3.10.13, Dovecot 2.4.1, MariaDB 11.8.6 e Roundcube 1.6.20. Documente diferenças de versão e confirme compatibilidade com os responsáveis.
- [ ] Em sessão local protegida, confira os mapas Postfix de domínios, contas ativas e aliases, o filtro de autenticação do Dovecot, as diretivas LMTP, Maildir, cache e o esquema padrão. Registre somente a conclusão das comparações. Preserve configurações e identidades existentes.
- [ ] Confirme resolução DNS, rotas privadas, relógio, porta, PKI e estado de carga e armazenamento. Combine o domínio e a caixa de teste, o remetente e o destinatário autorizados. Valide em ambiente isolado o backup e a restauração antes de autorizar instalação ou escrita.

```bash
bash infrastructure/deploy/preflight-agent.sh
```

## 2. Instalação autorizada do agente

- [ ] Registre a liberação de instalação do binário Linux AMD64 e verifique seu checksum pelo manifesto aprovado.
- [ ] Provisione somente a credencial leitora, pin, certificados e escopos locais aprovados. Valide a unidade systemd e o firewall antes de iniciar. Siga o [procedimento de instalação](DEPLOY.md#instalar-o-agente-em-modo-somente-leitura).
- [ ] Confirme `writes:false` no health mTLS após o início e após reiniciar o agente. Revise as condições que um processo sem privilégios recebe na unidade.
- [ ] Confirme que Postfix, Dovecot e Roundcube conservam suas versões, configurações e disponibilidade. Valide o serviço de e-mail enquanto painel e agente estiverem parados em uma janela aprovada.

## 3. Conexão com o painel

- [ ] Suba a release do painel com escritas de e-mail desabilitadas. Confira TLS do ingresso, health do PostgreSQL, sessão do master com segundo fator, origem HTTPS e rede privada.
- [ ] Cadastre a origem, o pin e o servidor pelo master. Faça o teste de conectividade com mTLS e confirme a rejeição de certificado incompatível em escopo isolado. Verifique que a porta do agente fica acessível somente pelo caminho autorizado.
- [ ] Execute as verificações de atualização, reinicialização, backup, restauração e rollback do painel em host isolado com os artefatos da release. Defina a versão segura para retorno.

## 4. Consulta do inventário real

- [ ] Descubra e vincule somente os domínios aprovados. Confira a correspondência de ID legado e nome, inclusive quando dois servidores usarem o mesmo ID.
- [ ] Valide o inventário como master, operador e gestor. Exercite URL e corpo modificados, domínio de outro cliente, vínculo removido e sessão de gestor revogada. Registre o resultado e a auditoria sem dados sensíveis.
- [ ] Em janela aprovada, comprove que perda de agente, rota ou conexão de leitura apresenta indisponibilidade no painel e que a leitura volta após a recuperação. Simule falhas do banco de e-mail apenas em ambiente isolado. Confira a continuidade do fluxo de e-mail durante a parada do Postgrid.

## 5. Escrita em domínio e caixa de teste autorizados

- [ ] Registre a autorização de escrita, operação e escopo precisos. Confirme que o agente habilitado expõe somente os domínios liberados no piloto, que o DBA provisionou a credencial de escrita e que o serviço oferece recibos. Habilite as duas pontas de acordo com o [procedimento de instalação](DEPLOY.md#habilitar-escrita-na-janela-autorizada).
- [ ] Crie uma caixa pelo painel. Autentique por IMAP e Roundcube com as credenciais recém-criadas. Envie SMTP autenticado para destino local autorizado e comprove o recebimento por Postfix e LMTP e a primeira criação do Maildir.
- [ ] Redefina a senha e comprove autenticação com a nova e rejeição da anterior. Teste caracteres especiais, não ASCII, NUL e limites de 71, 72 e 73 bytes UTF-8 com credenciais descartáveis. Valide login de amostras autorizadas dos formatos SHA512-CRYPT, BLF-CRYPT e CRYPT.
- [ ] Suspenda e reative a caixa. Registre separadamente o resultado de novas autenticações, sessões que já estavam abertas, recebimento SMTP direto, recebimento por alias e mensagens que já estavam em fila.
- [ ] Crie, altere e remova um alias individual autorizado. Comprove a entrega SMTP, a rejeição de destino inválido, o bloqueio de ciclos e o impedimento de encaminhamento externo para gestor.
- [ ] Se a coleta estiver liberada, receba mensagens e compare o consumo na caixa, no domínio, na empresa e no servidor com a medição no volume. Revise a última atualização e o acesso restrito ao Maildir.
- [ ] Exercite duplicidade, concorrência, recusa de escrita pelo operador e proteção entre domínios e servidores. No ensaio de perda de resposta, reconcilie pelo identificador e compare com o estado resultante antes de autorizar nova operação.

## 6. Liberação gradual

- [ ] Revise as evidências com os responsáveis por e-mail, segurança e operação. Registre quais funções, domínios, identidades e servidores foram aprovados.
- [ ] Libere o escopo em lotes autorizados, com observação de disponibilidade, falhas de autenticação, entrega e auditoria. Estabeleça responsável e prazo por pendência.
- [ ] Se houver perda de confiança nos escopos, recibos, integridade ou disponibilidade, pause escritas nas duas pontas e siga o [procedimento de reversão](ROLLBACK.md#reverter).
