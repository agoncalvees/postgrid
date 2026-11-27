import { Mail } from 'lucide-react'
import { messages } from '@/i18n/pt-BR'

export function Brand() {
  return <span className="brand"><span className="brand-mark"><Mail size={19} aria-hidden="true" /></span>{messages.brand}</span>
}
