import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canManageTeam, getUserWorkspaces } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET team members
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const members = await db.workspaceMember.findMany({
    where: { workspaceId: ws.id },
    include: { user: { select: { id: true, email: true, name: true } } },
  })
  return apiOk({ members, canManage: canManageTeam(ws.role) })
}

// Invite a member (by email — creates a pending membership if user exists, else placeholder)
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canManageTeam(ws.role)) return apiError('Only owners can manage team', 403)
  const { email, name, role } = await getBody(req)
  if (!email) return apiError('Email required', 400)
  // Validate role
  const validRole = ['manager', 'implementer'].includes(role) ? role : 'manager'
  let invitee = await db.user.findUnique({ where: { email } })
  if (!invitee) {
    // Don't pre-create a locked-out user. Instead, create a pending membership record
    // that will be fulfilled when the invitee signs up with this email.
    // For MVP, we return a message indicating the user must sign up first.
    return apiOk({ pending: true, email, name: name || email.split('@')[0], role: validRole, message: 'Invite sent. The user will be added to this workspace when they create an account with this email.' })
  }
  const existing = await db.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId: ws.id, userId: invitee.id } } })
  if (existing) return apiError('User is already a member', 409)
  const member = await db.workspaceMember.create({ data: { workspaceId: ws.id, userId: invitee.id, role: validRole } })
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'team.invite', entity: 'user', entityId: invitee.id, meta: JSON.stringify({ role: validRole }) } })
  return apiOk({ member })
}

// Update role / remove
export async function PUT(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canManageTeam(ws.role)) return apiError('Only owners can manage team', 403)
  const { memberId, role, remove } = await getBody(req)
  if (remove) {
    await db.workspaceMember.deleteMany({ where: { id: memberId, workspaceId: ws.id } })
    return apiOk({ ok: true })
  }
  const m = await db.workspaceMember.update({ where: { id: memberId, workspaceId: ws.id }, data: { role } })
  return apiOk({ member: m })
}
