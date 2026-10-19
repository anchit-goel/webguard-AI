import type { ReactNode } from 'react'
import { useDocumentTitle } from '@/hooks/usePage'

/** One <h1> per page; also sets the document title. */
export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  eyebrow?: ReactNode
}) {
  useDocumentTitle(title)
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 font-mono text-xs font-bold uppercase">{eyebrow}</div>}
        <h1 className="relative inline-block break-words text-3xl leading-none sm:text-4xl">
          <span className="relative z-10">{title}</span>
          <span aria-hidden className="absolute -bottom-1 left-0 right-0 z-0 h-3 bg-zap" />
        </h1>
        {subtitle && <p className="muted mt-3 max-w-2xl text-sm normal-case">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  )
}
