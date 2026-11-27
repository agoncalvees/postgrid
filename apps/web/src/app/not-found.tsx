import Link from 'next/link'
import { messages } from '@/i18n/pt-BR'

export default function NotFound() {
  return <main className="main"><h1>{messages.failure.missing}</h1><Link href="/">{messages.failure.home}</Link></main>
}
