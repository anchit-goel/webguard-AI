import { Home } from 'lucide-react'
import { ButtonLink } from '@/components/ui'
import { useDocumentTitle } from '@/hooks/usePage'

export default function NotFoundPage() {
  useDocumentTitle('Not found')
  return (
    <div className="flex min-h-[60dvh] items-center justify-center p-6">
      <div className="brut relative max-w-lg bg-surface p-8 text-center shadow-brut-lg">
        <span className="sticker absolute -right-3 -top-3 rotate-6">Lost in scope</span>
        <p className="font-display text-8xl font-bold leading-none text-brand dark:text-zap">404</p>
        <h1 className="mt-3 text-3xl">Page not found</h1>
        <p className="muted mt-2 text-sm normal-case">That route is outside the authorized scope of this application.</p>
        <ButtonLink to="/" className="mt-6" variant="secondary">
          <Home className="h-4 w-4" aria-hidden /> Back to dashboard
        </ButtonLink>
      </div>
    </div>
  )
}
