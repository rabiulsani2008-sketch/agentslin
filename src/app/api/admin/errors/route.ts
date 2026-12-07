import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/session'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: list errors, optionally filtered by category
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user || user.role !== 'admin') return apiError('Forbidden', 403)

  const url = new URL(req.url)
  const category = url.searchParams.get('category')
  const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100)

  const where: any = {}
  if (category && category !== 'all') where.category = category

  const [errors, total, byCategory] = await Promise.all([
    db.errorLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit }),
    db.errorLog.count({ where }),
    db.errorLog.groupBy({ by: ['category'], _count: true, where: { resolved: false } }),
  ])

  return apiOk({
    errors,
    total,
    byCategory: byCategory.map((c) => ({ category: c.category, count: c._count })),
  })
}

// PUT: mark error resolved
export async function PUT(req: Request) {
  const user = await getCurrentUser()
  if (!user || user.role !== 'admin') return apiError('Forbidden', 403)
  const url = new URL(req.url)
  const id = url.searchParams.get('id')
  if (!id) return apiError('id required', 400)
  await db.errorLog.update({ where: { id }, data: { resolved: true } })
  return apiOk({ ok: true })
}
