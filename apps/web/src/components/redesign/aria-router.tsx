'use client'

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { RouterProvider } from 'react-aria-components'

/** Integra os links do React Aria à navegação do App Router, sem recarregar a página. */
export function AriaRouter({ children }: { children: ReactNode }) {
  const router = useRouter()
  return <RouterProvider navigate={href => router.push(href)}>{children}</RouterProvider>
}
