import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { AppShell } from '@/components/features/AppShell'
import { ErrorBoundary } from '@/components/features/ErrorBoundary'
import { ProtectedRoute } from '@/components/features/ProtectedRoute'
import { Skeleton, Toaster } from '@/components/ui'
import DashboardPage from '@/pages/DashboardPage'
import LoginPage from '@/pages/LoginPage'
import NotFoundPage from '@/pages/NotFoundPage'
import ReportsPage from '@/pages/ReportsPage'
import ScanDetailPage from '@/pages/ScanDetailPage'
import ScansPage from '@/pages/ScansPage'
import TargetDetailPage from '@/pages/TargetDetailPage'
import TargetsPage from '@/pages/TargetsPage'

const StyleGuidePage = lazy(() => import('@/pages/StyleGuidePage'))

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5_000,
        refetchOnWindowFocus: true,
        // Never retry auth/permission/validation errors; retry transient failures once.
        retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
      },
    },
  })
}

export default function App({ client }: { client?: QueryClient }) {
  const qc = client ?? createQueryClient()
  return (
    <ErrorBoundary>
      <QueryClientProvider client={qc}>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/styleguide"
              element={
                <Suspense fallback={<Skeleton className="m-8 h-64" />}>
                  <StyleGuidePage />
                </Suspense>
              }
            />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route index element={<DashboardPage />} />
                <Route path="targets" element={<TargetsPage />} />
                <Route path="targets/:targetId" element={<TargetDetailPage />} />
                <Route path="scans" element={<ScansPage />} />
                <Route path="scans/:scanId" element={<ScanDetailPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="home" element={<Navigate to="/" replace />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
        <Toaster />
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
