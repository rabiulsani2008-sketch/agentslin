import { db } from '@/lib/db'
import { getCurrentUser, getUserWorkspaces, requireWorkspace, canManageTeam } from '@/lib/session'
import { apiOk, apiError, getBody } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// List user workspaces + current context summary
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const url = new URL(req.url)
  const wid = url.searchParams.get('workspaceId')
  const workspaces = await getUserWorkspaces(user.id)
  const current = await requireWorkspace(user.id, wid)

  // enrich with status
  const enriched = await Promise.all(workspaces.map(async (w) => {
    const [agent, deployment, products, conv] = await Promise.all([
      db.agent.findFirst({ where: { workspaceId: w.id } }),
      db.deployment.findFirst({ where: { workspaceId: w.id, status: 'published' } }),
      db.product.count({ where: { workspaceId: w.id } }),
      db.conversation.count({ where: { workspaceId: w.id } }),
    ])
    return {
      ...w,
      agentStatus: agent?.status ?? 'none',
      agentId: agent?.id ?? null,
      deploymentStatus: deployment?.status ?? 'none',
      productCount: products,
      conversationCount: conv,
    }
  }))

  return apiOk({ workspaces: enriched, current })
}

// Create a new workspace (client workspace for implementers, or a new business workspace)
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const { name, ownerType } = await getBody(req)
  if (!name) return apiError('Workspace name is required', 400)
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + user.id.slice(-6)
  const ws = await db.workspace.create({
    data: {
      name,
      slug,
      ownerType: ownerType === 'client' ? 'client' : 'business',
      ownerId: user.id,
      members: { create: { userId: user.id, role: 'owner' } },
    },
  })
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'workspace.create', entity: 'workspace', entityId: ws.id } })
  return apiOk({ workspace: ws })
}
