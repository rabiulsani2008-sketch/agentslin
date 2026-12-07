import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: audit logs for the current workspace
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const logs = await db.auditLog.findMany({
    where: { workspaceId: ws.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { user: { select: { id: true, name: true, email: true } } },
  })
  return apiOk({ logs })
}
