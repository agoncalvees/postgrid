import type { ReactNode } from 'react'

export function PageHeading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <header className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between">
    <div className="min-w-0">
      <h1 className="text-display-xs font-semibold text-primary">{title}</h1>
      {description && <p className="mt-1 text-md text-tertiary">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-3 max-md:w-full">{actions}</div>}
  </header>
}
