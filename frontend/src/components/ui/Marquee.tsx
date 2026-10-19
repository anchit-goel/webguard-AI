import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Seamless looping banner. The duplicate half is hidden from assistive tech. */
export function Marquee({ items, className }: { items: ReactNode[]; className?: string }) {
  const row = (hidden: boolean) => (
    <div className="flex shrink-0 items-center gap-8 pr-8" aria-hidden={hidden || undefined}>
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-8 whitespace-nowrap">
          {item}
          <span aria-hidden>✦</span>
        </span>
      ))}
    </div>
  )
  return (
    <div className={cn('overflow-hidden border-y-3 border-line bg-zap py-1.5 font-mono text-xs font-bold uppercase text-ink', className)}>
      <div className="flex w-max animate-marquee">
        {row(false)}
        {row(true)}
      </div>
    </div>
  )
}
