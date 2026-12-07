import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { computeContextHealth } from '@/lib/context/engine'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: compute onboarding progress for the current workspace.
// Returns a checklist of steps with completion status, guiding new users
// from context setup → agent generation → testing → deployment → first conversation.
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))

  const [business, products, policies, faqs, rules, sources, agent, deployment, conversations, health] = await Promise.all([
    db.businessProfile.findUnique({ where: { workspaceId: ws.id } }),
    db.product.count({ where: { workspaceId: ws.id } }),
    db.policy.count({ where: { workspaceId: ws.id } }),
    db.faq.count({ where: { workspaceId: ws.id } }),
    db.businessRule.count({ where: { workspaceId: ws.id, active: true } }),
    db.contextSource.count({ where: { workspaceId: ws.id } }),
    db.agent.findFirst({ where: { workspaceId: ws.id } }),
    db.deployment.findFirst({ where: { workspaceId: ws.id, status: 'published' } }),
    db.conversation.count({ where: { workspaceId: ws.id } }),
    computeContextHealth(ws.id),
  ])

  const steps = [
    {
      id: 'business',
      label: 'Add business profile',
      description: 'Name, type, hours, contact info',
      done: !!(business?.name && business?.businessHours),
      target: 'context',
      progress: [business?.name, business?.businessHours, business?.email || business?.phone].filter(Boolean).length,
      total: 3,
    },
    {
      id: 'context',
      label: 'Build business context',
      description: 'Products, policies, FAQs, rules',
      done: products > 0 && policies >= 3,
      target: 'context',
      progress: (products > 0 ? 1 : 0) + (policies >= 3 ? 1 : 0) + (faqs > 0 ? 1 : 0) + (rules > 0 ? 1 : 0),
      total: 4,
    },
    {
      id: 'sources',
      label: 'Connect information sources',
      description: 'Website, files, or catalog',
      done: sources >= 1,
      target: 'context',
      progress: sources,
      total: 1,
    },
    {
      id: 'agent',
      label: 'Generate your AI agent',
      description: 'Build from requirements + context',
      done: !!(agent && (agent.status === 'ready' || agent.status === 'published')),
      target: 'build',
      progress: agent ? 1 : 0,
      total: 1,
    },
    {
      id: 'test',
      label: 'Test your agent',
      description: 'Run batch tests or live chat',
      done: !!(agent && (agent.status === 'published')),
      target: 'test',
      progress: agent?.status === 'published' ? 1 : 0,
      total: 1,
    },
    {
      id: 'deploy',
      label: 'Deploy the widget',
      description: 'Publish to your website',
      done: !!deployment,
      target: 'deploy',
      progress: deployment ? 1 : 0,
      total: 1,
    },
    {
      id: 'conversation',
      label: 'Receive a real conversation',
      description: 'See your agent handle a customer',
      done: conversations >= 1,
      target: 'conversations',
      progress: Math.min(conversations, 1),
      total: 1,
    },
  ]

  const completed = steps.filter((s) => s.done).length
  const percent = Math.round((completed / steps.length) * 100)

  return apiOk({
    steps,
    completed,
    total: steps.length,
    percent,
    contextHealth: health.percent,
  })
}
