import { KeyRound, LogIn, ShieldAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { Logo } from '@/components/features/AppShell'
import { Button, Card, Input, Marquee } from '@/components/ui'
import { useDocumentTitle } from '@/hooks/usePage'
import { useLogin } from '@/hooks/queries'
import { useAuthStore } from '@/store/auth'

function loginMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'invalid_credentials') return 'Invalid username or password.'
    if (error.code === 'login_locked') return 'Too many failed attempts. This account is temporarily locked; try again in about 15 minutes.'
    if (error.isNetwork) return error.message
    return error.message
  }
  return 'Something went wrong. Please try again.'
}

export default function LoginPage() {
  useDocumentTitle('Sign in')
  const token = useAuthStore((s) => s.token)
  const verified = useAuthStore((s) => s.verified)
  const navigate = useNavigate()
  const location = useLocation()
  const login = useLogin()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [touched, setTouched] = useState(false)

  const from = (location.state as { from?: string } | null)?.from ?? '/'
  if (token && verified) return <Navigate to={from} replace />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!username.trim() || !password) return
    login.mutate({ username: username.trim(), password }, { onSuccess: () => navigate(from, { replace: true }) })
  }

  return (
    <div className="min-h-dvh">
      <Marquee items={['LOCAL TARGETS ONLY', 'AGENTIC WEB-APP SECURITY ASSESSMENT', 'AUTHORIZED TESTING ONLY']} />
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2 lg:py-20">
        <section aria-labelledby="hero-title" className="space-y-6">
          <Logo className="text-2xl" />
          <h1 id="hero-title" className="text-5xl leading-[0.95] sm:text-6xl">
            An AI agent that <span className="brut inline-block -rotate-1 bg-brand px-2 text-white">shows its work</span>
          </h1>
          <p className="max-w-md text-base normal-case">
            WebGuard AI plans, tests and verifies local web applications, then explains every decision. Observe, plan, act, analyze, decide: all on the record.
          </p>
          <ul className="flex flex-wrap gap-3 font-mono text-xs font-bold uppercase">
            <li className="sticker rotate-2">Browser-verified XSS</li>
            <li className="sticker -rotate-2 !bg-brand-soft">Deterministic 0–100 score</li>
            <li className="sticker rotate-1 !bg-sev-low">Explainable trace</li>
          </ul>
        </section>

        <Card className="p-6 sm:p-8" sticker="Analyst login">
          <form onSubmit={submit} noValidate className="space-y-5" aria-label="Sign in">
            <h2 className="flex items-center gap-2 text-2xl">
              <KeyRound className="h-6 w-6" aria-hidden /> Sign in
            </h2>
            <Input
              label="Username"
              name="username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={touched && !username.trim() ? 'Enter your username.' : null}
              autoFocus
            />
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={touched && !password ? 'Enter your password.' : null}
            />
            {login.isError && (
              <p role="alert" className="brut bg-sev-critical/20 p-3 text-sm font-bold">
                {loginMessage(login.error)}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" loading={login.isPending}>
              <LogIn className="h-5 w-5" aria-hidden /> Sign in
            </Button>
            <p className="muted flex items-start gap-2 text-xs normal-case">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              There is no public sign-up. Ask the backend operator to create a user with{' '}
              <code className="whitespace-nowrap">python -m backend.auth create-user &lt;name&gt;</code>.
            </p>
          </form>
        </Card>
      </div>
    </div>
  )
}
