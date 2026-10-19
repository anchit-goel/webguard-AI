import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface DialogShellProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  /** Extra classes for the <dialog> element. */
  className?: string
  variant: 'modal' | 'drawer'
  description?: string
}

/**
 * Built on the native <dialog>: showModal() gives us the focus trap, inert background,
 * Esc handling and top-layer stacking without any JS focus management.
 */
function DialogShell({ open, onClose, title, children, footer, className, variant, description }: DialogShellProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // A click on the <dialog> itself (not its children) is a backdrop click.
        if (e.target === e.currentTarget) onClose()
      }}
      className={cn(
        'brut bg-surface p-0 text-fg shadow-brut-lg',
        variant === 'modal' ? 'w-[min(92vw,34rem)] animate-pop' : 'm-0 ml-auto h-dvh max-h-none w-[min(100vw,46rem)] animate-slide',
        className,
      )}
    >
      {open && (
        <div className={cn('flex flex-col', variant === 'drawer' ? 'h-dvh' : 'max-h-[85dvh]')}>
          <header className="flex items-start justify-between gap-4 border-b-3 border-line bg-brand px-5 py-3 text-white">
            <div>
              <h2 id={titleId} className="text-lg leading-tight">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-0.5 text-xs normal-case opacity-90">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="brut brut-press shrink-0 bg-zap p-1 text-ink"
            >
              <X className="h-5 w-5" strokeWidth={3} />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-3 border-t-3 border-line bg-brand-wash p-4 text-ink">{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}

export type ModalProps = Omit<DialogShellProps, 'variant'>
export const Modal = (props: ModalProps) => <DialogShell variant="modal" {...props} />
export const Drawer = (props: ModalProps) => <DialogShell variant="drawer" {...props} />
