// Loopback TCP forwarder used ONLY by the native Windows laboratory as a stand-in for
// `ssh -L 127.0.0.1:<local>:127.0.0.1:<remote>`. It never listens outside 127.0.0.1 and
// never inspects traffic: mTLS stays end to end between panel and agent. The real SSH
// tunnel is validated separately against sshd on Debian 13.
//   node tcp-forward.mjs <local-port> <remote-port>
import { connect, createServer } from 'node:net'

const [listenPort, targetPort] = process.argv.slice(2).map(Number)
if (!Number.isInteger(listenPort) || !Number.isInteger(targetPort) || listenPort < 1024 || targetPort < 1024) {
  console.error('Uso: node tcp-forward.mjs <porta-local> <porta-destino>')
  process.exit(2)
}
const server = createServer(client => {
  const upstream = connect({ host: '127.0.0.1', port: targetPort })
  const close = () => { client.destroy(); upstream.destroy() }
  client.on('error', close)
  upstream.on('error', close)
  client.pipe(upstream).pipe(client)
})
server.listen(listenPort, '127.0.0.1', () => console.log(`túnel de laboratório 127.0.0.1:${listenPort} -> 127.0.0.1:${targetPort}`))
