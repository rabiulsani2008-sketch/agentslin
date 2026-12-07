import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET agent + versions + deployment status
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const agent = await db.agent.findFirst({
    where: { workspaceId: ws.id },
    include: { versions: { orderBy: { createdAt: 'desc' } }, deployments: true },
  })
  return apiOk({ agent })
}

// Update agent config
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)

  // Ensure an agent exists
  let agent = await db.agent.findFirst({ where: { workspaceId: ws.id } })
  const data: any = {}
  for (const f of ['name','purpose','instructions','tone','languages','qualityTier','modelProvider','modelName','fallbackModel','temperature','outputLimit','canRecommend','canEscalate','canCollectInfo','guardrails','capabilities','mustNot','escalateWhen']) {
    if (body[f] !== undefined) data[f] = body[f]
  }
  if (agent) {
    agent = await db.agent.update({ where: { id: agent.id }, data })
  } else {
    agent = await db.agent.create({ data: { workspaceId: ws.id, status: 'draft', ...data } })
  }
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'agent.update', entity: 'agent', entityId: agent.id } })
  return apiOk({ agent })
}

// DELETE agent (draft only)
export async function DELETE(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  await db.agent.deleteMany({ where: { workspaceId: ws.id, status: 'draft' } })
  return apiOk({ ok: true })
}
