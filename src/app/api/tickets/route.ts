import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: list tickets (optionally filtered by status)
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const url = new URL(req.url)
  const status = url.searchParams.get('status')
  const tickets = await db.ticket.findMany({
    where: { workspaceId: ws.id, ...(status && status !== 'all' ? { status } : {}) },
    orderBy: { updatedAt: 'desc' },
    take: 100,
    include: { workspace: { select: { name: true } } },
  })
  return apiOk({ tickets })
}

// POST: create/update ticket
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const { id, conversationId, customerId, subject, status, priority, assigneeId, tags, notes } = body

  if (id) {
    const data: any = {}
    if (status !== undefined) data.status = status
    if (priority !== undefined) data.priority = priority
    if (assigneeId !== undefined) data.assigneeId = assigneeId
    if (tags !== undefined) data.tags = tags ? JSON.stringify(tags) : null
    if (notes !== undefined) data.notes = notes
    const updated = await db.ticket.update({ where: { id, workspaceId: ws.id }, data })
    return apiOk({ ticket: updated })
  }

  if (!subject) return apiError('Subject required', 400)
  const created = await db.ticket.create({
    data: {
      workspaceId: ws.id,
      conversationId: conversationId || null,
      customerId: customerId || null,
      subject,
      status: status || 'open',
      priority: priority || 'normal',
      assigneeId: assigneeId || null,
      tags: tags ? JSON.stringify(tags) : null,
    },
  })
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'ticket.create', entity: 'ticket', entityId: created.id } })
  return apiOk({ ticket: created })
}

// DELETE: close/delete ticket
export async function DELETE(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id) return apiError('id required', 400)
  await db.ticket.updateMany({ where: { id, workspaceId: ws.id }, data: { status: 'closed' } })
  return apiOk({ ok: true })
}
