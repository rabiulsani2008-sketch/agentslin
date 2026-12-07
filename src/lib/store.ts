'use client'

import { create } from 'zustand'
import { api } from '@/lib/api-client'
import type { AuthUser, WorkspaceSummary } from '@/lib/types'

export type View =
  | 'home' | 'build' | 'context' | 'agent' | 'test' | 'deploy' | 'conversations'
  | 'workspaces' | 'team' | 'usage' | 'settings'
  | 'onboarding' | 'login' | 'signup'
  | 'admin' | 'tickets' | 'macros' | 'channels' | 'analytics'

interface AppState {
  user: AuthUser | null
  workspaces: WorkspaceSummary[]
  currentWorkspace: WorkspaceSummary | null
  view: View
  loading: boolean
  hydrated: boolean

  hydrate: () => Promise<void>
  setView: (v: View) => void
  setWorkspace: (id: string) => Promise<void>
  refreshWorkspaces: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  signup: (d: { email: string; password: string; name: string; ownerType?: string; businessName?: string }) => Promise<void>
  demo: () => Promise<void>
  logout: () => Promise<void>
}

export const useApp = create<AppState>((set, get) => ({
  user: null,
  workspaces: [],
  currentWorkspace: null,
  view: 'home',
  loading: false,
  hydrated: false,

  hydrate: async () => {
    // Timeout fallback: if auth check takes > 8s, show the app anyway (unauthenticated)
    // so the user is never stuck on the loading screen forever.
    const timeout = new Promise<{ user: null; workspaces: never[] }>((resolve) =>
      setTimeout(() => resolve({ user: null, workspaces: [] }), 8000)
    )
    try {
      const { user, workspaces } = await Promise.race([api.auth.me(), timeout])
      set({
        user,
        workspaces,
        currentWorkspace: workspaces[0] ?? null,
        view: user ? (workspaces.length ? 'home' : 'onboarding') : 'login',
        hydrated: true,
      })
    } catch {
      set({ user: null, hydrated: true, view: 'login' })
    }
  },

  setView: (v) => set({ view: v }),

  setWorkspace: async (id) => {
    const ws = get().workspaces.find((w) => w.id === id)
    if (ws) {
      set({ currentWorkspace: ws })
      await get().refreshWorkspaces()
    }
  },

  refreshWorkspaces: async () => {
    try {
      const { workspaces, current } = await api.workspaces.list()
      const cur = workspaces.find((w) => w.id === get().currentWorkspace?.id) ?? current ?? workspaces[0] ?? null
      set({ workspaces, currentWorkspace: cur })
    } catch { /* ignore */ }
  },

  login: async (email, password) => {
    set({ loading: true })
    try {
      await api.auth.login(email, password)
      await get().hydrate()
    } finally {
      set({ loading: false })
    }
  },

  signup: async (d) => {
    set({ loading: true })
    try {
      await api.auth.signup(d)
      await get().hydrate()
    } finally {
      set({ loading: false })
    }
  },

  demo: async () => {
    set({ loading: true })
    try {
      await api.auth.demo()
      await get().hydrate()
      await get().refreshWorkspaces()
    } finally {
      set({ loading: false })
    }
  },

  logout: async () => {
    await api.auth.logout()
    set({ user: null, workspaces: [], currentWorkspace: null, view: 'login' })
  },
}))

// Selectors / helpers
export function useWorkspaceId(): string | null {
  return useApp((s) => s.currentWorkspace?.id ?? null)
}
