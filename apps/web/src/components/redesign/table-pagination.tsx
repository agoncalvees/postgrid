'use client'

import { ArrowLeft, ArrowRight } from '@untitledui/icons'
import { Button } from '@/components/base/buttons/button'
import { redesignCopy } from './copy'

/** Paginação compacta em pt-BR com os botões oficiais. */
export function TablePagination({ page, total, count, onPageChange }: {
  page: number; total: number; count: number; onPageChange: (page: number) => void
}) {
  const text = redesignCopy.table
  return <div className="flex items-center justify-between gap-3 border-t border-secondary px-4 py-3 md:px-5">
    <p className="text-sm font-medium text-secondary" aria-live="polite">
      {total > 1 ? text.page(page, total) : text.results(count)}
    </p>
    {total > 1 && <div className="flex gap-2">
      <Button color="secondary" size="sm" iconLeading={ArrowLeft} isDisabled={page <= 1} onPress={() => onPageChange(page - 1)}>{text.previous}</Button>
      <Button color="secondary" size="sm" iconTrailing={ArrowRight} isDisabled={page >= total} onPress={() => onPageChange(page + 1)}>{text.next}</Button>
    </div>}
  </div>
}

/** Filtra e pagina uma lista local; a busca ignora acentos e caixa. */
export function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')
}

export function paginate<T>(items: T[], page: number, size: number) {
  const total = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(Math.max(1, page), total)
  return { total, current, rows: items.slice((current - 1) * size, current * size) }
}
