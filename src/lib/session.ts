import { cookies } from 'next/headers'
import { db } from './db'

export const SESSION_COOKIE = 'rf_session'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: string // "user" | "admin"
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(SESSION_COOKIE)?.value
    if (!token) return null
    const session = await db.session.findUnique({
      where: { token },
      include: { user: true },
    })
    if (!session) return null
    if (session.expiresAt < new Date()) return null
    return { id: session.user.id, email: session.user.email, name: session.user.name, role: session.user.role }
  } catch {
    return null
  }
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser()
  if (!user) throw new Error('UNAUTHORIZED')
  return user
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  })
}

export async function clearSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}

// ===== Workspace access =====

export type WorkspaceRole = 'owner' | 'manager' | 'implementer'

export interface WorkspaceContext {
  workspaceId: string
  role: WorkspaceRole
}

export async function getUserWorkspaces(userId: string) {
  const memberships = await db.workspaceMember.findMany({
    where: { userId },
    include: { workspace: true },
  })
  return memberships.map((m) => ({
    id: m.workspace.id,
    name: m.workspace.name,
    slug: m.workspace.slug,
    ownerType: m.workspace.ownerType,
    isDemo: m.workspace.isDemo,
    role: m.role as WorkspaceRole,
  }))
}

export async function resolveWorkspace(userId: string, workspaceId?: string | null) {
  const workspaces = await getUserWorkspaces(userId)
  if (workspaces.length === 0) return null
  if (workspaceId) {
    const ws = workspaces.find((w) => w.id === workspaceId)
    if (ws) return ws
  }
  // default to first
  return workspaces[0]
}

export async function requireWorkspace(userId: string, workspaceId?: string | null) {
  const ws = await resolveWorkspace(userId, workspaceId)
  if (!ws) throw new Error('NO_WORKSPACE')
  return ws
}

// Permission helpers — explicit action-level permissions
// Owner: full access including team management, billing, deletion
// Manager: manage conversations, tickets, macros, agent config, context — no team/billing
// Implementer: build/edit agent + context items, run tests — no deploy, no team, no destructive ops
export function canEdit(role: WorkspaceRole) {
  return role === 'owner' || role === 'manager' || role === 'implementer'
}
export function canEditContext(role: WorkspaceRole) {
  return role === 'owner' || role === 'manager' || role === 'implementer'
}
export function canEditAgent(role: WorkspaceRole) {
  return role === 'owner' || role === 'manager' || role === 'implementer'
}
export function canRunTests(role: WorkspaceRole) {
  return role === 'owner' || role === 'manager' || role === 'implementer'
}
export function canManageConversations(role: WorkspaceRole) {
  return role === 'owner' || role === 'manager'
}
export function canManageTeam(role: WorkspaceRole) {
  return role === 'owner'
}
export function canDeploy(role: WorkspaceRole) {
  return role === 'owner' || role === 'manager'
}
export function canDeleteWorkspace(role: WorkspaceRole) {
  return role === 'owner'
}
export function canManageBilling(role: WorkspaceRole) {
  return role === 'owner'
}

// ===== Admin access =====
export function isAdmin(user: AuthUser | null): boolean {
  return !!user && user.role === 'admin'
}

export async function requireAdmin(): Promise<AuthUser> {
  const user = await getCurrentUser()
  if (!user || user.role !== 'admin') throw new Error('FORBIDDEN')
  return user
}
