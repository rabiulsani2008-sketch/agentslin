import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// Publish a new version (snapshot config). Supports major flag.
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const agent = await db.agent.findFirst({ where: { workspaceId: ws.id } })
  if (!agent) return apiError('No agent to publish', 404)

  const versions = await db.agentVersion.findMany({ where: { agentId: agent.id }, orderBy: { createdAt: 'desc' } })
  const last = versions[0]
  let nextMajor = 1
  let nextMinor = 0
  if (last) {
    const [maj, min] = last.version.split('.').map((n) => parseInt(n, 10) || 0)
    if (body?.major) { nextMajor = maj + 1; nextMinor = 0 }
    else { nextMajor = maj; nextMinor = min + 1 }
  }
  const versionStr = `${nextMajor}.${nextMinor}`

  // unpublish previous
  await db.agentVersion.updateMany({ where: { agentId: agent.id, published: true }, data: { published: false } })
  const v = await db.agentVersion.create({
    data: {
      agentId: agent.id,
      version: versionStr,
      config: JSON.stringify({
        qualityTier: agent.qualityTier, tone: agent.tone, purpose: agent.purpose,
        capabilities: agent.capabilities, mustNot: agent.mustNot, escalateWhen: agent.escalateWhen,
        guardrails: agent.guardrails, model: agent.modelName, temperature: agent.temperature,
      }),
      changelog: body?.changelog || `Published version ${versionStr}`,
      published: true,
    },
  })
  await db.agent.update({ where: { id: agent.id }, data: { status: 'published', publishedVersionId: v.id } })
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'agent.publish', entity: 'agentVersion', entityId: v.id, meta: JSON.stringify({ version: versionStr }) } })
  return apiOk({ version: v, agent: { ...agent, status: 'published', publishedVersionId: v.id } })
}

// Rollback to a previous version
export async function PUT(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const { versionId } = body
  const v = await db.agentVersion.findFirst({ where: { id: versionId }, include: { agent: true } })
  if (!v || v.agent.workspaceId !== ws.id) return apiError('Version not found', 404)
  const cfg = JSON.parse(v.config)
  await db.agent.update({
    where: { id: v.agentId },
    data: {
      qualityTier: cfg.qualityTier, tone: cfg.tone, purpose: cfg.purpose,
      capabilities: cfg.capabilities, mustNot: cfg.mustNot, escalateWhen: cfg.escalateWhen,
      guardrails: cfg.guardrails, modelName: cfg.model, temperature: cfg.temperature,
      publishedVersionId: v.id,
    },
  })
  await db.agentVersion.updateMany({ where: { agentId: v.agentId, published: true }, data: { published: false } })
  await db.agentVersion.update({ where: { id: v.id }, data: { published: true } })
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'agent.rollback', entity: 'agentVersion', entityId: v.id } })
  return apiOk({ ok: true })
}
