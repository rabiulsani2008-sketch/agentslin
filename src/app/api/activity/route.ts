import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

interface ActivityItem {
  id: string
  type: 'agent' | 'conversation' | 'test' | 'context' | 'deploy' | 'feedback' | 'team'
  action: string
  title: string
  description?: string
  actor?: string
  createdAt: string
}

// GET: recent activity feed for the workspace — aggregates audit logs +
// recent conversation escalations into a single timeline.
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const limit = 15

  const [logs, escalatedConvos, recentFeedback] = await Promise.all([
    db.auditLog.findMany({
      where: { workspaceId: ws.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { user: { select: { name: true, email: true } } },
    }),
    db.conversation.findMany({
      where: { workspaceId: ws.id, status: 'escalated' },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      include: { customer: true },
    }),
    db.message.findMany({
      where: { conversation: { workspaceId: ws.id }, feedback: { rating: 'needs_improvement' } },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { conversation: { include: { customer: true } } },
    }),
  ])

  const items: ActivityItem[] = []

  // Map audit logs to activity items
  for (const log of logs) {
    const cfg = mapAction(log.action)
    if (!cfg) continue
    items.push({
      id: log.id,
      type: cfg.type,
      action: log.action,
      title: cfg.title,
      description: cfg.description,
      actor: log.user?.name ?? 'system',
      createdAt: log.createdAt.toISOString(),
    })
  }

  // Add escalated conversations
  for (const c of escalatedConvos) {
    items.push({
      id: `conv-esc-${c.id}`,
      type: 'conversation',
      action: 'conversation.escalated',
      title: 'Conversation escalated',
      description: `${c.customer?.name ?? 'A customer'} — ${c.title ?? 'conversation'}`,
      actor: 'AI',
      createdAt: c.updatedAt.toISOString(),
    })
  }

  // Add negative feedback
  for (const m of recentFeedback) {
    items.push({
      id: `fb-${m.id}`,
      type: 'feedback',
      action: 'feedback.needs_improvement',
      title: 'Response marked "needs improvement"',
      description: m.conversation?.customer?.name ? `From ${m.conversation.customer.name}` : undefined,
      actor: 'staff',
      createdAt: m.createdAt.toISOString(),
    })
  }

  // Deduplicate by id, sort by recency, limit
  const seen = new Set<string>()
  const unique = items.filter((i) => { if (seen.has(i.id)) return false; seen.add(i.id); return true })
  unique.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

  return apiOk({ activity: unique.slice(0, limit) })
}

function mapAction(action: string): { type: ActivityItem['type']; title: string; description?: string } | null {
  if (action.includes('agent.publish')) return { type: 'agent', title: 'Agent version published', description: 'A new agent version went live' }
  if (action.includes('agent.generate')) return { type: 'agent', title: 'Agent generated', description: 'New agent created from requirements' }
  if (action.includes('agent.rollback')) return { type: 'agent', title: 'Agent rolled back', description: 'Reverted to a previous version' }
  if (action.includes('agent.update')) return { type: 'agent', title: 'Agent updated', description: 'Agent configuration changed' }
  if (action.includes('test.run')) return { type: 'test', title: 'Test batch run', description: 'Batch test completed' }
  if (action.includes('deploy.publish')) return { type: 'deploy', title: 'Widget published', description: 'Support widget went live' }
  if (action.includes('context.ingest')) return { type: 'context', title: 'Context imported', description: 'Business information added' }
  if (action.includes('context.business')) return { type: 'context', title: 'Business profile updated' }
  if (action.includes('context.product')) return { type: 'context', title: 'Product added' }
  if (action.includes('workspace.create')) return { type: 'team', title: 'Workspace created' }
  if (action.includes('team.invite')) return { type: 'team', title: 'Team member invited' }
  if (action.includes('conversation.takeover')) return { type: 'conversation', title: 'Human took over a conversation' }
  if (action.includes('user.signup')) return { type: 'team', title: 'Account created' }
  return null
}
