import { redirect } from 'next/navigation'
import { Brand } from '@/components/brand'
import { Login } from '@/components/login'
import { messages } from '@/i18n/pt-BR'
import { actor } from '@/server/access'

export const metadata = { title: messages.auth.signIn }

export default async function SignInPage() {
  if (await actor()) redirect('/')
  return <main className="auth-page"><div className="auth-card"><Brand /><Login /></div></main>
}
