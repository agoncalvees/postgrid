'use client'
import { getCoreRowModel, getFilteredRowModel, getPaginationRowModel, useReactTable, flexRender, type ColumnDef } from '@tanstack/react-table'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { locale, messages } from '@/i18n/pt-BR'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { feedback } from '@/i18n/feedback'
import { Empty } from './ui/state'
import { Table, TableCell, TableHead } from './ui/table'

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
  return <section className="surface" aria-label={title}>
    <div className="toolbar"><label className="search"><Search size={16} aria-hidden="true" />
      <Input aria-label={labels.filter} placeholder={labels.filter} value={filter} onChange={event => setFilter(event.target.value)} />
    </label></div>
    <Table aria-label={title}>
      <thead>{table.getHeaderGroups().map(group => <tr key={group.id}>{group.headers.map(header =>
        <TableHead key={header.id}>{flexRender(header.column.columnDef.header, header.getContext())}</TableHead>)}</tr>)}</thead>
      <tbody>{table.getRowModel().rows.map(row => <tr key={row.id}>{row.getVisibleCells().map(cell =>
        <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}</tr>)}
        {!table.getRowModel().rows.length && <tr><TableCell colSpan={headings.length}><Empty>{filter && rows.length ? feedback.emptyFilter : labels.empty}</Empty></TableCell></tr>}
      </tbody>
    </Table>
    <div className="table-footer"><span aria-live="polite">{labels.rows} · {new Intl.NumberFormat(locale).format(table.getFilteredRowModel().rows.length)}
      {table.getPageCount() > 1 && <> · {feedback.page(table.getState().pagination.pageIndex + 1, table.getPageCount())}</>}</span>
      <div className="pagination">
        <Button variant="outline" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}><ChevronLeft size={15} aria-hidden="true" />{labels.previous}</Button>
        <Button variant="outline" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>{labels.next}<ChevronRight size={15} aria-hidden="true" /></Button>
      </div>
    </div>
  </section>
}
