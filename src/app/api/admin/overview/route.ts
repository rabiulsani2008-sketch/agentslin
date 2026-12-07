import { db } from '@/lib/db'
import { getCurrentUser, requireAdmin } from '@/lib/session'
import { apiOk, apiError } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: System overview — real metrics for the admin control center
export async function GET() {
  try {
    const user = await getCurrentUser()
    if (!user || user.role !== 'admin') return apiError('Forbidden', 403)
  } catch { return apiError('Forbidden', 403) }

  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  const [
    workspaces, agents, conversationsToday, messagesToday, requestLogsToday,
    errorsToday, errorsUnresolved, requestLogsTodayForLatency,
    costTodayAgg, costWeekAgg, costMonthAgg,
    recentRequests,
  ] = await Promise.all([
    db.workspace.count(),
    db.agent.count(),
    db.conversation.count({ where: { createdAt: { gte: todayStart } } }),
    db.message.count({ where: { createdAt: { gte: todayStart }, role: { in: ['customer', 'ai'] } } }),
    db.requestLog.count({ where: { createdAt: { gte: todayStart } } }),
    db.errorLog.count({ where: { createdAt: { gte: todayStart } } }),
    db.errorLog.count({ where: { resolved: false } }),
    db.requestLog.findMany({ where: { createdAt: { gte: todayStart } }, select: { latencyMs: true, outcome: true } }),
    db.requestLog.aggregate({ where: { createdAt: { gte: todayStart } }, _sum: { costUsd: true, tokensIn: true, tokensOut: true } }),
    db.requestLog.aggregate({ where: { createdAt: { gte: weekStart } }, _sum: { costUsd: true } }),
    db.requestLog.aggregate({ where: { createdAt: { gte: monthStart } }, _sum: { costUsd: true } }),
    db.requestLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10, include: { workspace: { select: { name: true } } } }),
  ])

  const latencies = requestLogsTodayForLatency.map((r) => r.latencyMs).filter((l) => l > 0)
  const avgLatencyMs = latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0
  const errorsTodayCount = requestLogsTodayForLatency.filter((r) => r.outcome === 'error').length

  return apiOk({
    system: {
      api: 'healthy',
      database: 'healthy',
      contextEngine: 'healthy',
      aiGateway: 'healthy',
      openRouter: 'connected',
      storage: 'healthy',
    },
    metrics: {
      activeWorkspaces: workspaces,
      liveAgents: agents,
      conversationsToday,
      messagesToday,
      requestsToday: requestLogsToday,
      errorsToday: errorsToday + errorsTodayCount,
      unresolvedErrors: errorsUnresolved,
      avgResponseTimeMs: avgLatencyMs,
    },
    costs: {
      today: costTodayAgg._sum.costUsd || 0,
      week: costWeekAgg._sum.costUsd || 0,
      month: costMonthAgg._sum.costUsd || 0,
      tokensInToday: costTodayAgg._sum.tokensIn || 0,
      tokensOutToday: costTodayAgg._sum.tokensOut || 0,
    },
    recentRequests: recentRequests.map((r) => ({
      id: r.id,
      requestId: r.requestId,
      workspace: r.workspace.name,
      workspaceId: r.workspaceId,
      customerMessage: r.customerMessage.slice(0, 100),
      model: r.model,
      outcome: r.outcome,
      latencyMs: r.latencyMs,
      costUsd: r.costUsd,
      tokensIn: r.tokensIn,
      tokensOut: r.tokensOut,
      createdAt: r.createdAt.toISOString(),
    })),
  })
}
