import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'
import { getTestCases, judgeTest, type TestCase } from '@/lib/agent/builder'
import { runAgent } from '@/lib/agent/pipeline'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

// POST: run a batch of tests (10 or 50)
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const batch = body.batch === 50 ? 50 : 10
  const agent = await db.agent.findFirst({ where: { workspaceId: ws.id } })
  if (!agent) return apiError('Generate an agent first', 404)

  const cases: TestCase[] = body.messages?.length ? body.messages : getTestCases(batch)
  const test = await db.test.create({ data: { workspaceId: ws.id, agentId: agent.id, name: `Test run ${batch}`, batch, status: 'running', summary: '{}' } })
  const summary: Record<string, { pass: number, review: number, fail: number }> = {}
  const results: any[] = []

  for (const tc of cases) {
    try {
      const r = await runAgent({ workspaceId: ws.id, agentId: agent.id, customerMessage: tc.message })
      const { verdict, explanation } = judgeTest(tc, r.content, r.decision)
      const tr = await db.testResult.create({
        data: {
          testId: test.id, category: tc.category, customerMessage: tc.message, aiAnswer: r.content,
          contextUsed: JSON.stringify({ products: r.context.products.map((p) => p.name), policies: r.context.policies.map((p) => `${p.type}: ${p.title}`), rules: r.context.rules.map((rl) => rl.title), conflicts: r.context.conflicts.map((c) => c.topic) }),
          sourcesUsed: JSON.stringify(r.sourcesUsed), decision: r.decision, expected: tc.expected, actual: r.decision, verdict, explanation,
        },
      })
      results.push(tr)
      summary[tc.category] = summary[tc.category] || { pass: 0, review: 0, fail: 0 }
      summary[tc.category][verdict]++
    } catch (e: any) {
      summary[tc.category] = summary[tc.category] || { pass: 0, review: 0, fail: 0 }
      summary[tc.category].fail++
      results.push({ category: tc.category, customerMessage: tc.message, aiAnswer: '', verdict: 'fail', explanation: e?.message || 'Error' })
    }
  }

  await db.test.update({ where: { id: test.id }, data: { status: 'completed', summary: JSON.stringify(summary) } })
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'test.run', entity: 'test', entityId: test.id, meta: JSON.stringify({ batch }) } })
  return apiOk({ test: { id: test.id, batch, status: 'completed', summary }, results })
}

// GET: list past tests
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const tests = await db.test.findMany({ where: { workspaceId: ws.id }, orderBy: { createdAt: 'desc' }, take: 20, include: { results: true } })
  return apiOk({ tests })
}
