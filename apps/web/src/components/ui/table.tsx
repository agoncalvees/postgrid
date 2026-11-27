import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={props['aria-label']}><table className={cn('data-table', className)} {...props} /></div>
}
export function TableHead(props: ComponentProps<'th'>) { return <th scope="col" {...props} /> }
export function TableCell(props: ComponentProps<'td'>) { return <td {...props} /> }
