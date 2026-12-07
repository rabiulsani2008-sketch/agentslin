import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { planFromRequirements, type DiscoveredRequirements } from '@/lib/agent/builder'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// Generate or update the agent from discovered requirements + plan overrides
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const { requirements, plan, overrides } = body as { requirements: DiscoveredRequirements; plan?: ReturnType<typeof planFromRequirements>; overrides?: Record<string, unknown> }

  const finalPlan = plan ?? planFromRequirements(requirements)
  const data = {
    name: overrides?.name as string || `${requirements.businessName || 'Support'} Agent`,
    purpose: finalPlan.purpose,
    capabilities: JSON.stringify(finalPlan.capabilities),
    mustNot: JSON.stringify(finalPlan.mustNot),
    escalateWhen: JSON.stringify(finalPlan.escalateWhen),
    guardrails: JSON.stringify(finalPlan.guardrails),
    tone: (overrides?.tone as string) || 'friendly',
    languages: requirements.languages || 'en',
    qualityTier: (overrides?.qualityTier as string) || finalPlan.recommendedTier,
    canRecommend: requirements.recommendProducts ?? true,
    canEscalate: requirements.escalationToHuman ?? true,
    canCollectInfo: requirements.collectCustomerInfo ?? true,
    instructions: (overrides?.instructions as string) || undefined,
    status: 'ready' as const,
  }

  let agent = await db.agent.findFirst({ where: { workspaceId: ws.id } })
  if (agent) {
    agent = await db.agent.update({ where: { id: agent.id }, data })
  } else {
    agent = await db.agent.create({ data: { workspaceId: ws.id, ...data } })
  }
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'agent.generate', entity: 'agent', entityId: agent.id } })
  return apiOk({ agent, plan: finalPlan })
}
