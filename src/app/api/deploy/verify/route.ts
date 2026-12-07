import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { apiOk, apiError, getBody } from '@/lib/api'
import { runAgent } from '@/lib/agent/pipeline'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

// POST /api/deploy/verify — end-to-end deployment verification.
// Runs a REAL test message through the exact same pipeline the embeddable widget uses,
// so users can prove the widget works before touching their website code.
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, new URL(req.url).searchParams.get('workspaceId'))
  const body = await getBody(req)
  const { deploymentId, message } = body as { deploymentId?: string; message?: string }

  const deployment = deploymentId
    ? await db.deployment.findFirst({ where: { id: deploymentId, workspaceId: ws.id }, include: { agent: true } })
    : await db.deployment.findFirst({ where: { workspaceId: ws.id }, orderBy: { updatedAt: 'desc' }, include: { agent: true } })

  if (!deployment) return apiOk({
    ok: false,
    steps: [
      { id: 'deployment', label: 'Widget deployment exists', status: 'fail', detail: 'No deployment found. Save and publish a widget first.' },
    ],
  })

  const steps: Array<{ id: string; label: string; status: 'pass' | 'fail' | 'warn'; detail: string }> = []

  // Step 1: deployment published
  steps.push({
    id: 'published',
    label: 'Widget is published',
    status: deployment.status === 'published' ? 'pass' : 'fail',
    detail: deployment.status === 'published' ? `Public key ${deployment.publicKey.slice(0, 14)}… is live.` : `Status is "${deployment.status}". Publish the widget to make it live.`,
  })

  // Step 2: agent attached + published
  const agentOk = !!deployment.agent && deployment.agent.status === 'published'
  steps.push({
    id: 'agent',
    label: 'Agent is published',
    status: agentOk ? 'pass' : 'fail',
    detail: agentOk ? `Agent "${deployment.agent.name}" is attached and published.` : 'The attached agent is missing or not published. Publish the agent first.',
  })

  // Step 3: AI pipeline — run a real message through the widget pipeline
  if (agentOk) {
    const testMessage = (message || 'Hello, this is a connection test. Can you help me?').slice(0, 300)
    const started = Date.now()
    try {
      const result = await runAgent({
        workspaceId: ws.id,
        agentId: deployment.agent.id,
        customerMessage: testMessage,
      })
      const latency = Date.now() - started
      const reply = result.content.trim()
      steps.push({
        id: 'ai',
        label: 'AI agent responds',
        status: reply && latency < 30000 ? 'pass' : 'warn',
        detail: reply
          ? `Real AI reply received in ${(latency / 1000).toFixed(1)}s: "${reply.slice(0, 140)}${reply.length > 140 ? '…' : ''}"`
          : 'The agent returned an empty response. Try re-testing.',
      })
    } catch (e: any) {
      steps.push({
        id: 'ai',
        label: 'AI agent responds',
        status: 'fail',
        detail: `The AI pipeline failed: ${e?.message || 'unknown error'}. This is what visitors would see as "agent unavailable".`,
      })
    }
  }

  const ok = steps.every((s) => s.status === 'pass')
  return apiOk({ ok, steps, publicKey: deployment.publicKey })
}
