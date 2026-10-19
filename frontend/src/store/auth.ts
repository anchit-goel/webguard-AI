import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { configureClient } from '@/api/client'
import type { LoginResponse } from '@/types/api'

interface AuthState {
  token: string | null
  expiresAt: string | null
  user: { id: string; username: string } | null
  /** true once /api/auth/me has confirmed (or rejected) a restored token. */
  verified: boolean
  setSession: (res: LoginResponse) => void
  setUser: (user: { id: string; username: string }) => void
  setVerified: (v: boolean) => void
  clear: () => void
}

/**
 * Token lives in sessionStorage: it survives reloads of the tab but is dropped when the tab closes,
 * which limits exposure compared with localStorage.
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      expiresAt: null,
      user: null,
      verified: false,
      setSession: (res) => set({ token: res.access_token, expiresAt: res.expires_at, user: res.user, verified: true }),
      setUser: (user) => set({ user, verified: true }),
      setVerified: (verified) => set({ verified }),
      clear: () => set({ token: null, expiresAt: null, user: null, verified: false }),
    }),
    {
      name: 'webguard-auth',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({ token: s.token, expiresAt: s.expiresAt, user: s.user }),
    },
  ),
)

// Connect the API client to the store (token source + 401 sink).
configureClient({
  getToken: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().clear(),
})
