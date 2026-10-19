import { AlertTriangle, CheckCircle2, Info, X, XOctagon } from 'lucide-react'
import { useToastStore, type ToastKind } from '@/store/toast'
import { cn } from '@/lib/utils'

const STYLE: Record<ToastKind, { cls: string; Icon: typeof Info }> = {
  success: { cls: 'bg-sev-low text-ink', Icon: CheckCircle2 },
  error: { cls: 'bg-sev-critical text-ink', Icon: XOctagon },
  info: { cls: 'bg-brand-soft text-ink', Icon: Info },
  warning: { cls: 'bg-zap text-ink', Icon: AlertTriangle },
}

/** Mount once. Errors are announced assertively, everything else politely. */
export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,24rem)] flex-col gap-3" aria-label="Notifications">
      {toasts.map((t) => {
        const { cls, Icon } = STYLE[t.kind]
        return (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={cn('brut pointer-events-auto flex animate-pop items-start gap-3 p-3 shadow-brut', cls)}
          >
            <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-bold uppercase">{t.title}</p>
              {t.message && <p className="mt-0.5 break-words text-xs">{t.message}</p>}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="shrink-0 p-0.5 hover:bg-black/10">
              <X className="h-4 w-4" strokeWidth={3} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
