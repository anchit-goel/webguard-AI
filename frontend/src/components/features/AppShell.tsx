import { LayoutDashboard, LogOut, Menu, Moon, Radar, ScrollText, ShieldAlert, Sun, Target as TargetIcon, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Button, Marquee } from '@/components/ui'
import { useLogout } from '@/hooks/queries'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/auth'
import { useThemeStore } from '@/store/theme'
import { toast } from '@/store/toast'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/targets', label: 'Targets', icon: TargetIcon },
  { to: '/scans', label: 'Scans', icon: Radar },
  { to: '/reports', label: 'Reports', icon: ScrollText },
]

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2 font-display text-xl font-bold uppercase tracking-tight', className)}>
      <span className="brut flex h-9 w-9 -rotate-6 items-center justify-center bg-zap text-ink shadow-brut-sm" aria-hidden>
        <ShieldAlert className="h-5 w-5" strokeWidth={3} />
      </span>
      WebGuard<span className="text-brand dark:text-zap">AI</span>
    </span>
  )
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Primary">
      <ul className="space-y-3">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'brut brut-press flex items-center gap-3 px-3 py-2.5 font-display text-sm font-bold uppercase',
                  isActive ? 'bg-zap text-ink' : 'bg-surface text-fg',
                )
              }
            >
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function UserMenu() {
  const user = useAuthStore((s) => s.user)
  const logout = useLogout()
  const { theme, toggle } = useThemeStore()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="ghost"
        onClick={toggle}
        aria-pressed={theme === 'dark'}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
        <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
      </Button>
      <span className="brut hidden bg-brand-soft px-2 py-1.5 font-mono text-xs font-bold text-ink sm:inline-block" title="Signed in as">
        {user?.username ?? '…'}
      </span>
      <Button
        size="sm"
        variant="danger"
        loading={logout.isPending}
        onClick={() => logout.mutate(undefined, { onSuccess: () => toast.info('Signed out') })}
      >
        <LogOut className="h-4 w-4" aria-hidden />
        Logout
      </Button>
    </div>
  )
}

export function AppShell() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="brut sr-only z-[200] bg-zap px-4 py-2 font-bold text-ink focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Marquee
        items={[
          'LOCAL TARGETS ONLY · 127.0.0.1 / localhost',
          'AUTHORIZED ASSESSMENTS ONLY',
          'AGENT: OBSERVE → PLAN → ACT → ANALYZE → DECIDE',
          'A SCORE OF 100 DOES NOT PROVE SAFETY',
        ]}
      />
      <div className="mx-auto grid max-w-[96rem] gap-6 p-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:p-6">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="flex items-center justify-between gap-3 lg:block">
            <Logo />
            <Button
              size="sm"
              variant="ghost"
              className="lg:hidden"
              aria-expanded={open}
              aria-controls="primary-nav"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
              Menu
            </Button>
          </div>
          <div id="primary-nav" className={cn('mt-5 space-y-5', open ? 'block' : 'hidden lg:block')}>
            <NavList onNavigate={() => setOpen(false)} />
            <div className="brut -rotate-1 bg-sev-critical p-3 text-ink shadow-brut" role="note">
              <p className="flex items-center gap-1.5 font-display text-sm font-bold uppercase">
                <ShieldAlert className="h-4 w-4" aria-hidden /> Local targets only
              </p>
              <p className="mt-1 text-xs normal-case">
                Only <code>localhost</code> and <code>127.0.0.1</code> can be scanned. Never test systems you do not own.
              </p>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="brut mb-6 flex flex-wrap items-center justify-between gap-3 bg-surface px-4 py-3 shadow-brut">
            <span className="sticker -rotate-2 !bg-sev-critical">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> LOCAL TARGETS ONLY
            </span>
            <UserMenu />
          </header>
          <main id="main" key={pathname} tabIndex={-1} className="min-w-0 outline-none">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}
