import { useQuery } from '@tanstack/react-query'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { authApi } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import { ErrorState, Skeleton } from '@/components/ui'
import { keys } from '@/hooks/queries'
import { useAuthStore } from '@/store/auth'

/**
 * Guards authenticated routes. After a reload the persisted token is re-validated with GET /api/auth/me;
 * a 401 (from this or any later request) clears the store and redirects to /login.
 */
export function ProtectedRoute() {
  const token = useAuthStore((s) => s.token)
  const verified = useAuthStore((s) => s.verified)
  const setUser = useAuthStore((s) => s.setUser)
  const location = useLocation()

  const me = useQuery({
    queryKey: keys.me,
    enabled: !!token && !verified,
    retry: (count, err) => !(err instanceof ApiError && err.status === 401) && count < 1,
    queryFn: async () => {
      const user = await authApi.me()
      setUser(user)
      return user
    },
  })

  if (!token) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (!verified) {
    if (me.isError) {
      return (
        <div className="mx-auto max-w-xl p-8">
          <ErrorState error={me.error} title="Could not restore your session" onRetry={() => me.refetch()} />
        </div>
      )
    }
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-8" role="status" aria-label="Restoring session">
        <Skeleton className="h-12 w-1/2" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }
  return <Outlet />
}
