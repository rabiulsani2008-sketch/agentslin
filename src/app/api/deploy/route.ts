import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canDeploy } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: list deployments / single
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const deployments = await db.deployment.findMany({ where: { workspaceId: ws.id }, orderBy: { createdAt: 'desc' }, include: { agent: true } })
  return apiOk({ deployments })
}

// POST: create/update deployment (widget config) and publish
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canDeploy(ws.role)) return apiError('You do not have deploy access', 403)
  const body = await getBody(req)
  const agent = await db.agent.findFirst({ where: { workspaceId: ws.id } })
  if (!agent) return apiError('Generate and publish an agent first', 404)
  const { id, widgetName, welcomeMessage, position, accentColor, logoUrl, language, domain, publish } = body
  const data = {
    agentId: agent.id,
    widgetName: widgetName || 'Support',
    welcomeMessage: welcomeMessage || 'Hi! How can I help you today?',
    position: position || 'bottom-right',
    accentColor: accentColor || '#e0533a',
    logoUrl: logoUrl || null,
    language: language || 'en',
    domain: domain || null,
    status: publish ? 'published' : 'draft',
  }
  let deployment
  if (id) {
    deployment = await db.deployment.update({ where: { id, workspaceId: ws.id }, data })
  } else {
    deployment = await db.deployment.create({ data: { workspaceId: ws.id, ...data } })
  }
  if (publish) {
    await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'deploy.publish', entity: 'deployment', entityId: deployment.id } })
  }
  return apiOk({ deployment })
}

// DELETE: pause deployment
export async function DELETE(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canDeploy(ws.role)) return apiError('You do not have deploy access', 403)
  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (id) await db.deployment.update({ where: { id, workspaceId: ws.id }, data: { status: 'paused' } })
  return apiOk({ ok: true })
}
