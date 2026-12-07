// Lightweight API client. Workspace id is passed as a query param.

import type {
  WorkspaceSummary, BusinessProfile, Product, Policy, Faq, BusinessRule,
  ContextSource, ContextConflict, ContextHealth, Agent, Deployment,
  Conversation, TestRun, UsageSummary,
} from '@/lib/types'

async function req<T>(path: string, options: RequestInit = {}, workspaceId?: string | null): Promise<T> {
  const url = new URL(path, window.location.origin)
  if (workspaceId) url.searchParams.set('workspaceId', workspaceId)
  const res = await fetch(url.toString(), {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers as any) },
    ...options,
  })
  const text = await res.text()
  let data: any = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  if (!res.ok) {
    const msg = data?.error || `Request failed (${res.status})`
    const err = new Error(msg) as any
    err.status = res.status
    err.data = data
    throw err
  }
  return data as T
}

export const api = {
  auth: {
    me: () => req<{ user: AuthUser | null; workspaces: WorkspaceSummary[] }>('/api/auth/me'),
    login: (email: string, password: string) => req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
    signup: (d: { email: string; password: string; name: string; ownerType?: string; businessName?: string }) => req('/api/auth/signup', { method: 'POST', body: JSON.stringify(d) }),
    logout: () => req('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) }),
    demo: () => req('/api/demo', { method: 'POST' }),
  },
  workspaces: {
    list: () => req<{ workspaces: WorkspaceSummary[]; current: WorkspaceSummary | null }>('/api/workspaces'),
    create: (name: string, ownerType: 'business' | 'client') => req<{ workspace: any }>('/api/workspaces', { method: 'POST', body: JSON.stringify({ name, ownerType }) }),
  },
  context: {
    get: (wid: string) => req<{ workspace: any; business: BusinessProfile | null; products: Product[]; policies: Policy[]; faqs: Faq[]; rules: BusinessRule[]; sources: ContextSource[]; conflicts: ContextConflict[]; health: ContextHealth }>(`/api/context`, {}, wid),
    upsert: (wid: string, body: any) => req('/api/context', { method: 'POST', body: JSON.stringify(body) }, wid),
    remove: (wid: string, type: string, id: string) => req(`/api/context?type=${type}&id=${id}`, { method: 'DELETE' }, wid),
    ingest: (wid: string, body: any) => req('/api/context/ingest', { method: 'POST', body: JSON.stringify(body) }, wid),
    search: (wid: string, q: string) => req<{ results: any; total: number }>(`/api/context/search?q=${encodeURIComponent(q)}`, {}, wid),
  },
  agent: {
    get: (wid: string) => req<{ agent: (Agent & { versions: any[]; deployments: Deployment[] }) | null }>('/api/agent', {}, wid),
    update: (wid: string, body: any) => req<{ agent: Agent }>('/api/agent', { method: 'POST', body: JSON.stringify(body) }, wid),
    generate: (wid: string, body: any) => req<{ agent: Agent; plan: any }>('/api/agent/generate', { method: 'POST', body: JSON.stringify(body) }, wid),
    publish: (wid: string, body: any) => req('/api/agent/publish', { method: 'POST', body: JSON.stringify(body) }, wid),
    rollback: (wid: string, versionId: string) => req('/api/agent/publish', { method: 'PUT', body: JSON.stringify({ versionId }) }, wid),
  },
  builder: {
    parse: (wid: string, text: string, current?: any) => req('/api/builder', { method: 'POST', body: JSON.stringify({ text, current }) }, wid),
    answer: (wid: string, body: any) => req('/api/builder', { method: 'PUT', body: JSON.stringify(body) }, wid),
  },
  test: {
    run: (wid: string, batch: 10 | 50) => req<{ test: any; results: any[] }>('/api/test/run', { method: 'POST', body: JSON.stringify({ batch }) }, wid),
    list: (wid: string) => req<{ tests: TestRun[] }>('/api/test/run', {}, wid),
  },
  conversations: {
    list: (wid: string) => req<{ conversations: Conversation[] }>('/api/conversations', {}, wid),
    get: (wid: string, id: string) => req<{ conversation: Conversation }>(`/api/conversations?id=${id}`, {}, wid),
    send: (wid: string, conversationId: string, message: string) => req('/api/conversations', { method: 'POST', body: JSON.stringify({ conversationId, message }) }, wid),
    action: (wid: string, body: any) => req('/api/conversations', { method: 'PUT', body: JSON.stringify(body) }, wid),
    feedback: (wid: string, body: any) => req('/api/conversations/feedback', { method: 'POST', body: JSON.stringify(body) }, wid),
    exportUrl: (wid: string, format: 'csv' | 'json', conversationId?: string) => {
      const u = new URL('/api/conversations/export', window.location.origin)
      u.searchParams.set('workspaceId', wid)
      u.searchParams.set('format', format)
      if (conversationId) u.searchParams.set('conversationId', conversationId)
      return u.toString()
    },
  },
  deploy: {
    list: (wid: string) => req<{ deployments: (Deployment & { agent: Agent })[] }>('/api/deploy', {}, wid),
    save: (wid: string, body: any) => req<{ deployment: Deployment }>('/api/deploy', { method: 'POST', body: JSON.stringify(body) }, wid),
    pause: (wid: string, id: string) => req(`/api/deploy?id=${id}`, { method: 'DELETE' }, wid),
    verify: (wid: string, body: { deploymentId?: string; message?: string }) =>
      req<{ ok: boolean; steps: Array<{ id: string; label: string; status: 'pass' | 'fail' | 'warn'; detail: string }>; publicKey?: string }>('/api/deploy/verify', { method: 'POST', body: JSON.stringify(body) }, wid),
  },
  voice: {
    // Returns transcribed text from a base64 audio recording (real ASR, server-side)
    transcribe: async (audioBase64: string): Promise<string> => {
      const res = await fetch('/api/voice/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio: audioBase64 }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || 'Transcription failed')
      return data.text as string
    },
    // Returns an object URL for spoken audio (real TTS, server-side). Caller must revokeObjectURL.
    // Throws an error with `status: 422` / `code: 'BANGLA'` when the text is Bangla-heavy —
    // the server engine would garble it, so callers fall back to the browser voice.
    speak: async (text: string, speed = 1.0): Promise<string> => {
      const res = await fetch('/api/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, speed }),
      })
      if (!res.ok) {
        let data: any = null
        try { data = await res.json() } catch { /* non-JSON error body */ }
        const err = new Error(data?.error || 'Speech synthesis failed') as any
        err.status = res.status
        err.code = data?.code
        throw err
      }
      const blob = await res.blob()
      return URL.createObjectURL(blob)
    },
  },
  ai: {
    research: (wid: string, body: { query?: string; url?: string; read?: boolean }) =>
      req<{ results?: any[]; topPage?: any; page?: any }>('/api/ai/research', { method: 'POST', body: JSON.stringify(body) }, wid),
  },
  usage: {
    get: (wid: string) => req<UsageSummary>('/api/usage', {}, wid),
  },
  team: {
    get: (wid: string) => req<{ members: any[]; canManage: boolean }>('/api/team', {}, wid),
    invite: (wid: string, body: any) => req('/api/team', { method: 'POST', body: JSON.stringify(body) }, wid),
    update: (wid: string, body: any) => req('/api/team', { method: 'PUT', body: JSON.stringify(body) }, wid),
  },
  improvements: {
    get: (wid: string) => req<{ recommendations: any[]; signals: any }>('/api/improvements', {}, wid),
  },
  onboarding: {
    get: (wid: string) => req<{ steps: any[]; completed: number; total: number; percent: number; contextHealth: number }>('/api/onboarding', {}, wid),
  },
  analytics: {
    get: (wid: string) => req<{ total: number; escalated: number; resolved: number; active: number; humanHandled: number; resolutionRate: number; escalationRate: number; topDecisions: any[]; topTopics: any[] }>('/api/analytics', {}, wid),
  },
  notifications: {
    get: (wid: string) => req<{ notifications: any[]; count: number }>('/api/notifications', {}, wid),
  },
  activity: {
    get: (wid: string) => req<{ activity: any[] }>('/api/activity', {}, wid),
  },
  audit: {
    list: (wid: string) => req<{ logs: any[] }>('/api/audit', {}, wid),
  },
  admin: {
    overview: () => req<any>('/api/admin/overview'),
    requests: (params?: { id?: string; limit?: number; offset?: number; outcome?: string }) => {
      const u = new URL('/api/admin/requests', window.location.origin)
      if (params?.id) u.searchParams.set('id', params.id)
      if (params?.limit) u.searchParams.set('limit', String(params.limit))
      if (params?.offset) u.searchParams.set('offset', String(params.offset))
      if (params?.outcome) u.searchParams.set('outcome', params.outcome)
      return req<any>(u.pathname + '?' + u.searchParams.toString())
    },
    costs: () => req<any>('/api/admin/costs'),
    errors: (category?: string) => req<any>(category ? `/api/admin/errors?category=${category}` : '/api/admin/errors'),
    resolveError: (id: string) => req(`/api/admin/errors?id=${id}`, { method: 'PUT' }),
  },
  macros: {
    list: (wid: string) => req<{ macros: any[] }>('/api/macros', {}, wid),
    save: (wid: string, body: any) => req('/api/macros', { method: 'POST', body: JSON.stringify(body) }, wid),
    remove: (wid: string, id: string) => req(`/api/macros?id=${id}`, { method: 'DELETE' }, wid),
  },
  tickets: {
    list: (wid: string, status?: string) => req<{ tickets: any[] }>(`/api/tickets${status ? `?status=${status}` : ''}`, {}, wid),
    save: (wid: string, body: any) => req('/api/tickets', { method: 'POST', body: JSON.stringify(body) }, wid),
    close: (wid: string, id: string) => req(`/api/tickets?id=${id}`, { method: 'DELETE' }, wid),
  },
  channels: {
    list: (wid: string) => req<{ channels: any[] }>('/api/channels', {}, wid),
    save: (wid: string, body: any) => req('/api/channels', { method: 'POST', body: JSON.stringify(body) }, wid),
  },
}

export type { AuthUser } from '@/lib/types'
import type { AuthUser } from '@/lib/types'
