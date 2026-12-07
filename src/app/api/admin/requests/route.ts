import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/session'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: list request logs (paginated) or single request detail by id
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user || user.role !== 'admin') return apiError('Forbidden', 403)

  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100)
  const offset = parseInt(url.searchParams.get('offset') || '0')
  const outcome = url.searchParams.get('outcome')

  if (id) {
    // Single request detail
    const log = await db.requestLog.findFirst({
      where: { id },
      include: { workspace: { select: { name: true, slug: true } } },
    })
    if (!log) return apiError('Request not found', 404)
    return apiOk({ request: log })
  }

  const where: any = {}
  if (outcome && outcome !== 'all') where.outcome = outcome

  const [requests, total] = await Promise.all([
    db.requestLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
      include: { workspace: { select: { name: true } } },
    }),
    db.requestLog.count({ where }),
  ])

  return apiOk({ requests, total })
}
