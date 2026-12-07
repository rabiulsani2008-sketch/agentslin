import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/session'
import { apiOk, apiError } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: cost breakdown by workspace, agent, and model
export async function GET() {
  const user = await getCurrentUser()
  if (!user || user.role !== 'admin') return apiError('Forbidden', 403)

  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  // Get all request logs this month
  const logs = await db.requestLog.findMany({
    where: { createdAt: { gte: monthStart } },
    select: { workspaceId: true, model: true, costUsd: true, tokensIn: true, tokensOut: true, latencyMs: true, outcome: true },
  })

  // Aggregate by workspace
  const byWorkspace = new Map<string, { cost: number; tokens: number; requests: number; errors: number }>()
  const byModel = new Map<string, { cost: number; tokens: number; requests: number }>()

  for (const log of logs) {
    const ws = byWorkspace.get(log.workspaceId) || { cost: 0, tokens: 0, requests: 0, errors: 0 }
    ws.cost += log.costUsd
    ws.tokens += log.tokensIn + log.tokensOut
    ws.requests++
    if (log.outcome === 'error') ws.errors++
    byWorkspace.set(log.workspaceId, ws)

    const model = log.model || 'unknown'
    const m = byModel.get(model) || { cost: 0, tokens: 0, requests: 0 }
    m.cost += log.costUsd
    m.tokens += log.tokensIn + log.tokensOut
    m.requests++
    byModel.set(model, m)
  }

  // Enrich workspace names
  const workspaceIds = Array.from(byWorkspace.keys())
  const workspaces = await db.workspace.findMany({ where: { id: { in: workspaceIds } }, select: { id: true, name: true } })
  const wsNameMap = new Map(workspaces.map((w) => [w.id, w.name]))

  return apiOk({
    byWorkspace: Array.from(byWorkspace.entries()).map(([id, v]) => ({
      workspaceId: id,
      workspace: wsNameMap.get(id) || 'Unknown',
      ...v,
      avgCostPerRequest: v.requests > 0 ? v.cost / v.requests : 0,
    })).sort((a, b) => b.cost - a.cost),
    byModel: Array.from(byModel.entries()).map(([model, v]) => ({
      model,
      ...v,
      avgCostPerRequest: v.requests > 0 ? v.cost / v.requests : 0,
    })).sort((a, b) => b.cost - a.cost),
    total: {
      cost: logs.reduce((s, l) => s + l.costUsd, 0),
      tokens: logs.reduce((s, l) => s + l.tokensIn + l.tokensOut, 0),
      requests: logs.length,
      avgLatencyMs: logs.length > 0 ? Math.round(logs.reduce((s, l) => s + l.latencyMs, 0) / logs.length) : 0,
    },
  })
}
