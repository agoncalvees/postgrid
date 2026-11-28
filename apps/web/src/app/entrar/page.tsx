import Image from 'next/image'
import { redirect } from 'next/navigation'
import { Brand } from '@/components/brand'
import { Login } from '@/components/login'
import { messages } from '@/i18n/pt-BR'
import { actor } from '@/server/access'

export const metadata = { title: messages.auth.signIn }

export default async function SignInPage() {
  if (await actor()) redirect('/')
  return <main className="pg-login">
    <div className="pg-login-area">
      <section className="pg-login-form" aria-label="Acesso ao Postgrid">
        <Brand />
        <Login />
      </section>
    </div>
    <div className="pg-login-art" aria-hidden="true">
      <Image alt="" src="/images/postgrid/p0/identidade-seguranca.webp" width={900} height={900}
        sizes="(min-width: 900px) min(51vw, 720px), 1px" priority />
    </div>
  </main>
}
