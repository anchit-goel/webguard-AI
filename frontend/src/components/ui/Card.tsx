import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Tone = 'white' | 'lavender' | 'purple' | 'yellow'
const TONES: Record<Tone, string> = {
  white: 'bg-surface text-fg',
  lavender: 'bg-brand-soft text-ink',
  purple: 'bg-brand text-white',
  yellow: 'bg-zap text-ink',
}

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: Tone
  /** Lift on hover like a button (for clickable cards). */
  interactive?: boolean
  /** Small rotated sticker in the top-right corner. */
  sticker?: ReactNode
}

export function Card({ tone = 'white', interactive, sticker, className, children, ...rest }: CardProps) {
  return (
    <div
      className={cn('brut relative p-5', interactive ? 'brut-press cursor-pointer' : 'shadow-brut', TONES[tone], className)}
      {...rest}
    >
      {sticker && (
        <span className="sticker absolute -right-3 -top-3 rotate-3" aria-hidden={typeof sticker !== 'string'}>
          {sticker}
        </span>
      )}
      {children}
    </div>
  )
}

export function CardTitle({ className, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn('mb-3 text-lg leading-tight', className)} {...rest} />
}
