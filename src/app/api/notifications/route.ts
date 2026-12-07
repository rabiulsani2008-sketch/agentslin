import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { computeContextHealth } from '@/lib/context/engine'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: notifications for the current workspace — escalated conversations,
// context health warnings, and unread feedback.
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))

  const [escalatedConvos, health, negativeFeedback] = await Promise.all([
    db.conversation.findMany({
      where: { workspaceId: ws.id, status: 'escalated' },
      include: { customer: true, _count: { select: { messages: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    }),
    computeContextHealth(ws.id),
    db.message.count({
      where: { conversation: { workspaceId: ws.id }, feedback: { rating: 'needs_improvement' } },
    }),
  ])

  type Notification = {
    id: string
    type: 'escalation' | 'context' | 'feedback'
    severity: 'warning' | 'info'
    title: string
    description: string
    target: string
    targetId?: string
    createdAt: string
  }
  const notifications: Notification[] = []

  for (const c of escalatedConvos) {
    notifications.push({
      id: `esc-${c.id}`,
      type: 'escalation',
      severity: 'warning',
      title: 'Conversation escalated',
      description: `${c.customer?.name ?? 'A customer'} — ${c.title ?? 'conversation'}`,
      target: 'conversations',
      targetId: c.id,
      createdAt: c.updatedAt.toISOString(),
    })
  }

  for (const issue of health.issues) {
    if (issue.severity === 'warning') {
      notifications.push({
        id: `ctx-${issue.area}-${issue.message.slice(0, 20)}`,
        type: 'context',
        severity: 'warning',
        title: issue.message,
        description: `${issue.area}${issue.action ? ` · ${issue.action}` : ''}`,
        target: 'context',
        createdAt: new Date().toISOString(),
      })
    }
  }

  if (negativeFeedback > 0) {
    notifications.push({
      id: `feedback-${negativeFeedback}`,
      type: 'feedback',
      severity: 'info',
      title: `${negativeFeedback} response${negativeFeedback > 1 ? 's' : ''} marked "needs improvement"`,
      description: 'Review feedback to improve your agent',
      target: 'conversations',
      createdAt: new Date().toISOString(),
    })
  }

  // sort by severity (warning first) then recency
  notifications.sort((a, b) => {
    if (a.severity === 'warning' && b.severity !== 'warning') return -1
    if (a.severity !== 'warning' && b.severity === 'warning') return 1
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })

  return apiOk({ notifications, count: notifications.length })
}
