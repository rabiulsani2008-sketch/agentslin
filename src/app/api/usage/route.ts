import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: usage summary for current month + recent events
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))

  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const events = await db.usageEvent.findMany({ where: { workspaceId: ws.id, createdAt: { gte: monthStart } } })

  const totalMessages = events.filter((e) => e.type === 'live_message' || e.type === 'ai_request').length
  const testMessages = events.filter((e) => e.type === 'test_message').length
  const liveMessages = events.filter((e) => e.type === 'live_message').length
  const escalations = events.filter((e) => e.type === 'escalation').length
  const totalCost = events.reduce((s, e) => s + (e.costUsd || 0), 0)
  const tokensIn = events.reduce((s, e) => s + (e.tokensIn || 0), 0)
  const tokensOut = events.reduce((s, e) => s + (e.tokensOut || 0), 0)

  // daily series (last 14 days)
  const daily: { date: string; messages: number; cost: number }[] = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    const key = d.toISOString().slice(0, 10)
    const dayEvents = events.filter((e) => e.createdAt.toISOString().slice(0, 10) === key)
    daily.push({ date: key, messages: dayEvents.length, cost: dayEvents.reduce((s, e) => s + (e.costUsd || 0), 0) })
  }

  return apiOk({
    summary: { totalMessages, testMessages, liveMessages, escalations, totalCost, tokensIn, tokensOut },
    daily,
  })
}
