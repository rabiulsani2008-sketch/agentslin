import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: list macros
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const macros = await db.macro.findMany({ where: { workspaceId: ws.id, active: true }, orderBy: { usageCount: 'desc' } })
  return apiOk({ macros })
}

// POST: create/update macro
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const { id, title, content, category, shortcut } = body
  if (!title || !content) return apiError('Title and content required', 400)

  if (id) {
    const updated = await db.macro.update({ where: { id, workspaceId: ws.id }, data: { title, content, category: category || 'general', shortcut } })
    return apiOk({ macro: updated })
  }
  const created = await db.macro.create({ data: { workspaceId: ws.id, title, content, category: category || 'general', shortcut } })
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'macro.create', entity: 'macro', entityId: created.id } })
  return apiOk({ macro: created })
}

// DELETE
export async function DELETE(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id) return apiError('id required', 400)
  await db.macro.deleteMany({ where: { id, workspaceId: ws.id } })
  return apiOk({ ok: true })
}
