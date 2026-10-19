import clsx, { type ClassValue } from 'clsx'

export const cn = (...inputs: ClassValue[]) => clsx(inputs)

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString()
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms) || ms < 0) return '-'
  if (ms < 1000) return `${Math.round(ms)}ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(1)}s`
  const m = Math.floor(s / 60)
  return `${m}m ${Math.round(s % 60)}s`
}

/** Elapsed milliseconds between two ISO times (end defaults to `now`). */
export function elapsedMs(start: string | null | undefined, end?: string | null, now = Date.now()): number | null {
  if (!start) return null
  const a = new Date(start).getTime()
  const b = end ? new Date(end).getTime() : now
  return Number.isNaN(a) || Number.isNaN(b) ? null : Math.max(0, b - a)
}

export function shortId(id: string): string {
  return id.slice(0, 8)
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** Pretty JSON for display. Output is only ever rendered as a text node (escaped). */
export function toPrettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}

export function titleCase(snake: string): string {
  return snake.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}
