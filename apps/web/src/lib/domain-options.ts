type Domain = { serverId: string; name: string; server?: string; company?: string }

export function domainOptions(domains: Domain[], showServer: boolean) {
  const nameCounts = new Map<string, number>()
  const usedLabels = new Map<string, number>()
  for (const domain of domains) nameCounts.set(domain.name, (nameCounts.get(domain.name) ?? 0) + 1)

  return domains.map(domain => {
    const duplicate = (nameCounts.get(domain.name) ?? 0) > 1
    const context = duplicate ? (showServer ? domain.server : domain.company) : undefined
    const label = context ? `${domain.name} · ${context}` : domain.name
    const occurrence = (usedLabels.get(label) ?? 0) + 1
    usedLabels.set(label, occurrence)
    return { key: `${domain.serverId}/${domain.name}`, label: occurrence > 1 ? `${label} (${occurrence})` : label }
  })
}
