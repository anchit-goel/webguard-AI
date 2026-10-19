import { Check, Copy } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g
// Highlighting is capped so a giant evidence blob can never freeze the UI.
const HIGHLIGHT_LIMIT = 40_000

/**
 * Tokenizes JSON into React elements. Every token is rendered as a *text node*,
 * so hostile content (e.g. a captured <script> payload) is escaped by React and can never execute.
 */
function highlightJson(code: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let i = 0
  for (const m of code.matchAll(TOKEN)) {
    const at = m.index ?? 0
    if (at > last) out.push(code.slice(last, at))
    const [full, str, colon, literal] = m
    if (str) {
      out.push(
        <span key={i++} className={colon ? 'text-[#c4b5fd]' : 'text-[#fde047]'}>
          {str}
        </span>,
      )
      if (colon) out.push(colon)
    } else if (literal) {
      out.push(
        <span key={i++} className="text-[#a78bfa]">
          {full}
        </span>,
      )
    } else {
      out.push(
        <span key={i++} className="text-[#f0abfc]">
          {full}
        </span>,
      )
    }
    last = at + full.length
  }
  if (last < code.length) out.push(code.slice(last))
  return out
}

export interface CodeBlockProps {
  code: string
  /** Label shown in the header bar (e.g. "json", "payload"). */
  language?: string
  title?: string
  maxHeight?: string
  className?: string
}

export function CodeBlock({ code, language = 'text', title, maxHeight = '20rem', className }: CodeBlockProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const body = useMemo(
    () => (language === 'json' && code.length <= HIGHLIGHT_LIMIT ? highlightJson(code) : code),
    [code, language],
  )

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard unavailable (insecure context); the text stays selectable */
    }
  }

  return (
    <figure className={cn('brut overflow-hidden bg-black text-[#e9e5ff] shadow-brut-sm', className)}>
      <figcaption className="flex items-center justify-between gap-2 border-b-3 border-line bg-brand-deep px-3 py-1.5 text-white">
        <span className="truncate font-mono text-xs font-bold uppercase">
          {title ?? language}
          {title && <span className="ml-2 text-[#fde047]">/{language}</span>}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 border-2 border-white bg-black px-2 py-0.5 font-mono text-xs font-bold uppercase hover:bg-zap hover:text-ink"
          aria-label={copied ? 'Copied to clipboard' : `Copy ${title ?? language} to clipboard`}
        >
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </figcaption>
      {/* tabIndex lets keyboard users scroll long blocks. */}
      <pre tabIndex={0} className="overflow-auto p-3 text-xs leading-relaxed" style={{ maxHeight }}>
        <code className="whitespace-pre-wrap break-words">{body}</code>
      </pre>
    </figure>
  )
}
