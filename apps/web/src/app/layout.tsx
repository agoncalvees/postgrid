import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/inter'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/source-sans-3/latin-400.css'
import '@fontsource/source-sans-3/latin-600.css'
import { locale, messages } from '@/i18n/pt-BR'
import './globals.css'

export const metadata: Metadata = { title: { default: messages.brand, template: '%s · Postgrid' },
  description: 'Administração de e-mail corporativo.' }

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang={locale}><body>{children}</body></html>
}
