'use client'
import { getCoreRowModel, getFilteredRowModel, getPaginationRowModel, useReactTable, flexRender, type ColumnDef } from '@tanstack/react-table'
import { ChevronLeft, ChevronRight, SearchLg } from '@untitledui/icons'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { TableCard } from '@/components/application/table/table'
import { Button } from '@/components/base/buttons/button'
import { Input } from '@/components/base/input/input'
import { locale, messages } from '@/i18n/pt-BR'
import { feedback } from '@/i18n/feedback'

type Cell = string | { label: string; href: string }
type Row = { id: string; cells: Cell[] }

export function Catalog({ title, headings, rows }: { title: string; headings: string[]; rows: Row[] }) {
  const [filter, setFilter] = useState('')
  const columns = useMemo<ColumnDef<Row>[]>(() => headings.map((header, index) => ({
    id: String(index), header,
    accessorFn: row => {
      const cell = row.cells[index]
      return typeof cell === 'string' ? cell : cell.label
    },
    cell: ({ row, getValue }) => {
      const cell = row.original.cells[index]
      return typeof cell === 'string' ? String(getValue()) : <Link className="table-link" href={cell.href}>{cell.label}</Link>
    },
  })), [headings])
  const labels = messages.labels
  // TanStack Table manages pagination and filtering behind its stable table instance.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows, columns, getRowId: row => row.id, state: { globalFilter: filter },
    globalFilterFn: 'includesString', getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageIndex: 0, pageSize: 20 } },
  })
  const filtered = table.getFilteredRowModel().rows.length
  return <TableCard.Root size="sm">
    <TableCard.Header title={title} contentTrailing={
      <Input aria-label={labels.filter} placeholder={labels.filter} icon={SearchLg} size="sm"
        value={filter} onChange={setFilter} className="w-full md:max-w-64" />
    } />
    <div className="overflow-x-auto">
      <table aria-label={title} className="w-full text-left">
        <thead className="bg-secondary">
          <tr>{table.getHeaderGroups().map(group => group.headers.map(header =>
            <th key={header.id} scope="col" className="px-5 py-2 text-xs font-semibold whitespace-nowrap text-quaternary">
              {flexRender(header.column.columnDef.header, header.getContext())}
            </th>))}</tr>
        </thead>
        <tbody className="divide-y divide-secondary">
          {table.getRowModel().rows.map(row => <tr key={row.id} className="hover:bg-primary_hover">
            {row.getVisibleCells().map((cell, index) => <td key={cell.id}
              className={index === 0 ? 'px-5 py-3 text-sm font-medium break-words text-primary' : 'px-5 py-3 text-sm break-words text-tertiary'}>
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </td>)}
          </tr>)}
          {!filtered && <tr><td colSpan={headings.length} className="px-5 py-10 text-center text-sm text-tertiary">
            {filter && rows.length ? feedback.emptyFilter : labels.empty}
          </td></tr>}
        </tbody>
      </table>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-secondary px-4 py-3 text-sm text-tertiary sm:px-5">
      <span aria-live="polite">{labels.rows} · {new Intl.NumberFormat(locale).format(filtered)}
        {table.getPageCount() > 1 && <> · {feedback.page(table.getState().pagination.pageIndex + 1, table.getPageCount())}</>}</span>
      <div className="flex flex-wrap gap-2">
        <Button color="secondary" size="sm" iconLeading={ChevronLeft} isDisabled={!table.getCanPreviousPage()}
          onPress={() => table.previousPage()}>{labels.previous}</Button>
        <Button color="secondary" size="sm" iconTrailing={ChevronRight} isDisabled={!table.getCanNextPage()}
          onPress={() => table.nextPage()}>{labels.next}</Button>
      </div>
    </div>
  </TableCard.Root>
}
