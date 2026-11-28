export function AuditSkeleton() {
  return <section aria-busy="true" aria-label="Carregando auditoria" className="rounded-xl border border-secondary bg-primary">
    <div className="border-b border-secondary p-5">
      <div className="h-5 w-44 rounded bg-tertiary motion-safe:animate-pulse" />
    </div>
    <div aria-hidden="true" className="divide-y divide-secondary">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="grid grid-cols-2 gap-5 p-5 sm:grid-cols-4">
        {[3, 2, 4, 1].map(length => <div key={length} className="h-3 rounded bg-tertiary motion-safe:animate-pulse" />)}
      </div>)}
    </div>
  </section>
}
