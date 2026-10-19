import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface TabItem {
  id: string
  label: string
  icon?: ReactNode
  count?: number
}

const tabId = (group: string, id: string) => `${group}-tab-${id}`
const panelId = (group: string, id: string) => `${group}-panel-${id}`

export function Tabs({
  tabs,
  value,
  onChange,
  label,
  idPrefix = 'tabs',
}: {
  tabs: TabItem[]
  value: string
  onChange: (id: string) => void
  label: string
  idPrefix?: string
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  // WAI-ARIA tabs: arrow keys move focus and selection, Home/End jump.
  const onKeyDown = (e: KeyboardEvent) => {
    const index = tabs.findIndex((t) => t.id === value)
    let next = index
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    else return
    e.preventDefault()
    onChange(tabs[next].id)
    refs.current[tabs[next].id]?.focus()
  }

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap gap-2 border-b-3 border-line pb-0">
      {tabs.map((t) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el
            }}
            role="tab"
            type="button"
            id={tabId(idPrefix, t.id)}
            aria-selected={active}
            aria-controls={panelId(idPrefix, t.id)}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cn(
              'brut -mb-[3px] flex items-center gap-2 border-b-0 px-4 py-2 font-display text-sm font-bold uppercase transition-transform',
              active ? 'translate-y-0 bg-brand text-white shadow-brut-sm' : 'bg-surface text-fg hover:-translate-y-0.5',
            )}
          >
            {t.icon}
            {t.label}
            {t.count !== undefined && (
              <span className={cn('border-2 border-line px-1.5 font-mono text-xs', active ? 'bg-zap text-ink' : 'bg-brand-soft text-ink')}>
                {t.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({
  id,
  active,
  idPrefix = 'tabs',
  children,
}: {
  id: string
  active: boolean
  idPrefix?: string
  children: ReactNode
}) {
  // Only the active panel is mounted so hidden tabs never poll or render large lists.
  return (
    <div role="tabpanel" id={panelId(idPrefix, id)} aria-labelledby={tabId(idPrefix, id)} hidden={!active} tabIndex={0} className="pt-5">
      {active ? children : null}
    </div>
  )
}
