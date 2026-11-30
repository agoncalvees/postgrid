# Certificados mTLS

O agente só aceita conexões TLS 1.3 com certificado de cliente emitido pela CA instalada **e** com o SHA-256 da folha igual a `AGENT_CLIENT_PIN`. O cliente, seja o operador pelo túnel ou o painel no futuro, valida o certificado do agente pela mesma CA e confere o pin do agente.

## 1. Gerar a PKI na estação do operador

Execute numa estação confiável, **fora do Papa1**, com OpenSSL 3. O script cria uma CA própria, a folha do agente com SAN `IP:127.0.0.1` e `DNS:localhost` e a folha do cliente.

```bash
bash pki/gerar-certificados.sh --out ~/postgrid-papa1-pki --agent-name postgrid-agent.papa1.internal
```

| Arquivo | Destino |
| --- | --- |
| `ca.pem` | Papa1, como `panel-ca.pem`, e estação do operador |
| `ca-key.pem` | **Somente** no cofre do operador, offline. Nunca no Papa1 |
| `agent.pem`, `agent-key.pem` | Papa1, como `agent.pem` e `agent-key.pem` |
| `cliente.pem`, `cliente-key.pem` | Estação do operador ou host do painel. Nunca no Papa1 |
| `cliente.pin` | Valor de `AGENT_CLIENT_PIN` no `agent.env` do Papa1 |
| `agent.pin` | Conferência do agente pelo túnel e futuro cadastro no painel |

A validade padrão é de 397 dias. Registre as datas de expiração no índice da sessão.

## 2. Transferir para o Papa1

Transfira somente `ca.pem`, `agent.pem` e `agent-key.pem` pelo canal aprovado, por exemplo `scp` para um diretório temporário do administrador com `umask 077`. Não use diretórios compartilhados.

## 3. Instalar no Papa1

Execute depois de `instalar.sh`, que cria `/etc/postgrid-agent/secrets` como `root:root 0700`.

```bash
sudo install -o root -g root -m 0600 ca.pem        /etc/postgrid-agent/secrets/panel-ca.pem
sudo install -o root -g root -m 0600 agent.pem     /etc/postgrid-agent/secrets/agent.pem
sudo install -o root -g root -m 0600 agent-key.pem /etc/postgrid-agent/secrets/agent-key.pem
shred -u ca.pem agent.pem agent-key.pem
```

O systemd entrega esses arquivos ao processo por `LoadCredential=`. A conta `postgrid-agent` não lê `/etc/postgrid-agent` diretamente.

Grave o pin do cliente em `/etc/postgrid-agent/agent.env`, substituindo `SUBSTITUA_PELO_PIN_DO_CLIENTE` pelo conteúdo de `cliente.pin`: 64 caracteres hexadecimais, sem espaços. Confira com `sudo bash validar.sh`. As linhas dos certificados e do pin devem ficar `OK`.

## 4. Conferir o pin do agente pela estação

Com o túnel aberto ([TUNEL-SSH.md](TUNEL-SSH.md)):

```bash
openssl s_client -connect 127.0.0.1:18443 -servername localhost -tls1_3 \
  -CAfile ~/postgrid-papa1-pki/ca.pem -cert ~/postgrid-papa1-pki/cliente.pem -key ~/postgrid-papa1-pki/cliente-key.pem \
  </dev/null 2>/dev/null | openssl x509 -outform DER | openssl dgst -sha256 -r | cut -d ' ' -f 1
cat ~/postgrid-papa1-pki/agent.pin
```

Os dois valores precisam ser idênticos.

## Rotação e revogação

Para trocar a folha do agente ou do cliente, gere uma PKI nova num diretório novo. Instale os três arquivos do agente, atualize `AGENT_CLIENT_PIN` e reinicie com `sudo systemctl restart postgrid-agent.service`. A troca do pin invalida imediatamente o cliente anterior. Para revogar o acesso sem reemissão, pare o serviço ou feche o túnel.
