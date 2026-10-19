import { create } from 'zustand'

export type ToastKind = 'success' | 'error' | 'info' | 'warning'
export interface ToastItem {
  id: number
  kind: ToastKind
  title: string
  message?: string
}

interface ToastState {
  toasts: ToastItem[]
  push: (kind: ToastKind, title: string, message?: string) => void
  dismiss: (id: number) => void
}

let nextId = 1

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (kind, title, message) => {
    const id = nextId++
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, kind, title, message }] }))
    // Errors stay longer so they can be read.
    setTimeout(() => get().dismiss(id), kind === 'error' ? 8000 : 4500)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export const toast = {
  success: (title: string, message?: string) => useToastStore.getState().push('success', title, message),
  error: (title: string, message?: string) => useToastStore.getState().push('error', title, message),
  info: (title: string, message?: string) => useToastStore.getState().push('info', title, message),
  warning: (title: string, message?: string) => useToastStore.getState().push('warning', title, message),
}
