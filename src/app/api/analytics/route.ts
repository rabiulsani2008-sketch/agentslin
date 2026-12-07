import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: conversation analytics — top intents, resolution rate, escalation rate, volume trend.
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))

  const conversations = await db.conversation.findMany({
    where: { workspaceId: ws.id },
    include: { messages: { where: { role: 'ai' }, select: { decision: true, contextUsed: true } } },
  })

  const total = conversations.length
  const escalated = conversations.filter((c) => c.status === 'escalated').length
  const resolved = conversations.filter((c) => c.status === 'resolved').length
  const active = conversations.filter((c) => c.status === 'active').length
  const humanHandled = conversations.filter((c) => c.handledBy === 'human').length

  // Top intents (decisions from AI messages)
  const decisionCounts: Record<string, number> = {}
  for (const c of conversations) {
    for (const m of c.messages) {
      if (m.decision) decisionCounts[m.decision] = (decisionCounts[m.decision] || 0) + 1
    }
  }
  const topDecisions = Object.entries(decisionCounts).map(([k, v]) => ({ decision: k, count: v })).sort((a, b) => b.count - a.count)

  // Top topics (from contextUsed JSON — extract products/policies mentioned)
  const topicCounts: Record<string, number> = {}
  for (const c of conversations) {
    for (const m of c.messages) {
      if (!m.contextUsed) continue
      try {
        const ctx = JSON.parse(m.contextUsed)
        for (const p of (ctx.products || [])) topicCounts[p] = (topicCounts[p] || 0) + 1
        for (const p of (ctx.policies || [])) {
          const parts = String(p).split(':')
          const t = parts[0].trim()
          topicCounts[t] = (topicCounts[t] || 0) + 1
        }
      } catch {}
    }
  }
  const topTopics = Object.entries(topicCounts).map(([k, v]) => ({ topic: k, count: v })).sort((a, b) => b.count - a.count).slice(0, 6)

  // Resolution rate (resolved + closed as % of total that are no longer active)
  const finished = conversations.filter((c) => c.status === 'resolved' || c.status === 'closed').length
  const resolutionRate = total > 0 ? Math.round((finished / total) * 100) : 0
  const escalationRate = total > 0 ? Math.round((escalated / total) * 100) : 0

  return apiOk({
    total,
    escalated,
    resolved,
    active,
    humanHandled,
    resolutionRate,
    escalationRate,
    topDecisions,
    topTopics,
  })
}
