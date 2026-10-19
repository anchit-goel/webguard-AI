import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export function Table({ className, children, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="brut overflow-x-auto bg-surface shadow-brut">
      <table className={cn('w-full border-collapse text-left text-sm', className)} {...rest}>
        {children}
      </table>
    </div>
  )
}

export const THead = ({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={cn('border-b-3 border-line bg-brand text-white', className)} {...rest} />
)
export const TBody = (props: HTMLAttributes<HTMLTableSectionElement>) => <tbody {...props} />

export const Tr = ({ className, ...rest }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cn('border-b-2 border-line last:border-b-0', className)} {...rest} />
)

export const Td = ({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn('px-3 py-3 align-top', className)} {...rest} />
)

export type SortState = 'asc' | 'desc' | null

/** Header cell; pass `onSort` to render a real <button> so sorting is keyboard accessible. */
export function Th({
  children,
  sort,
  onSort,
  className,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & { sort?: SortState; onSort?: () => void }) {
  const ariaSort = sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : onSort ? 'none' : undefined
  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={cn('px-3 py-2.5 font-display text-xs font-bold uppercase tracking-wider', className)}
      {...rest}
    >
      {onSort ? (
        <button type="button" onClick={onSort} className="inline-flex items-center gap-1 uppercase hover:underline">
          {children}
          {sort === 'asc' ? (
            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
          ) : sort === 'desc' ? (
            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <ChevronsUpDown className="h-3.5 w-3.5 opacity-70" aria-hidden />
          )}
        </button>
      ) : (
        children
      )}
    </th>
  )
}
