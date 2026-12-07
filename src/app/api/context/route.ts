import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { computeContextHealth } from '@/lib/context/engine'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: returns full context review + health
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))

  const [business, products, policies, faqs, rules, sources, conflicts, health] = await Promise.all([
    db.businessProfile.findUnique({ where: { workspaceId: ws.id } }),
    db.product.findMany({ where: { workspaceId: ws.id }, include: { source: true }, orderBy: { createdAt: 'desc' } }),
    db.policy.findMany({ where: { workspaceId: ws.id }, include: { source: true }, orderBy: { type: 'asc' } }),
    db.faq.findMany({ where: { workspaceId: ws.id }, include: { source: true }, orderBy: { createdAt: 'desc' } }),
    db.businessRule.findMany({ where: { workspaceId: ws.id }, orderBy: { createdAt: 'desc' } }),
    db.contextSource.findMany({ where: { workspaceId: ws.id }, orderBy: { priority: 'desc' } }),
    db.contextConflict.findMany({ where: { workspaceId: ws.id }, include: { sourceA: true, sourceB: true } }),
    computeContextHealth(ws.id),
  ])

  return apiOk({
    workspace: ws,
    business,
    products: products.map((p) => ({ ...p, variants: safe(p.variants), attributes: safe(p.attributes) })),
    policies,
    faqs: faqs.map((f) => ({ ...f, tags: safe(f.tags) })),
    rules,
    sources,
    conflicts,
    health,
  })
}

// POST: upsert business profile
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const { action } = body

  if (action === 'business') {
    const b = body.business
    const data = {
      name: b.name,
      type: b.type || null,
      description: b.description || null,
      location: b.location || null,
      language: b.language || 'en',
      brandTone: b.brandTone || null,
      businessHours: b.businessHours || null,
      email: b.email || null,
      phone: b.phone || null,
      address: b.address || null,
      currency: b.currency || 'USD',
    }
    const profile = await db.businessProfile.upsert({
      where: { workspaceId: ws.id },
      create: { workspaceId: ws.id, ...data },
      update: data,
    })
    await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'context.business.update', entity: 'businessProfile', entityId: profile.id } })
    return apiOk({ business: profile })
  }

  if (action === 'product') {
    const p = body.product
    const data = {
      name: p.name, category: p.category || null, description: p.description || null,
      price: p.price != null && p.price !== '' ? Number(p.price) : null,
      currency: p.currency || 'USD', availability: p.availability || null,
      variants: p.variants ? JSON.stringify(p.variants) : null,
      attributes: p.attributes ? JSON.stringify(p.attributes) : null,
      sourceId: p.sourceId || null,
    }
    if (p.id) {
      const updated = await db.product.update({ where: { id: p.id, workspaceId: ws.id }, data })
      return apiOk({ product: updated })
    }
    const created = await db.product.create({ data: { workspaceId: ws.id, ...data } })
    await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'context.product.create', entity: 'product', entityId: created.id } })
    return apiOk({ product: created })
  }

  if (action === 'policy') {
    const p = body.policy
    const data = { type: p.type, title: p.title, content: p.content, region: p.region || null, sourceId: p.sourceId || null }
    if (p.id) {
      const updated = await db.policy.update({ where: { id: p.id, workspaceId: ws.id }, data })
      return apiOk({ policy: updated })
    }
    const created = await db.policy.create({ data: { workspaceId: ws.id, ...data } })
    return apiOk({ policy: created })
  }

  if (action === 'faq') {
    const f = body.faq
    const data = { question: f.question, answer: f.answer, tags: f.tags ? JSON.stringify(f.tags) : null, sourceId: f.sourceId || null }
    if (f.id) {
      const updated = await db.faq.update({ where: { id: f.id, workspaceId: ws.id }, data })
      return apiOk({ faq: updated })
    }
    const created = await db.faq.create({ data: { workspaceId: ws.id, ...data } })
    return apiOk({ faq: created })
  }

  if (action === 'rule') {
    const r = body.rule
    const data = { type: r.type, title: r.title, content: r.content, active: r.active ?? true, sourceId: r.sourceId || null }
    if (r.id) {
      const updated = await db.businessRule.update({ where: { id: r.id, workspaceId: ws.id }, data })
      return apiOk({ rule: updated })
    }
    const created = await db.businessRule.create({ data: { workspaceId: ws.id, ...data } })
    return apiOk({ rule: created })
  }

  if (action === 'source') {
    const s = body.source
    const data = { name: s.name, type: s.type, uri: s.uri || null, priority: Number(s.priority) || 50, notes: s.notes || null, status: s.status || 'active' }
    if (s.id) {
      const updated = await db.contextSource.update({ where: { id: s.id, workspaceId: ws.id }, data })
      return apiOk({ source: updated })
    }
    const created = await db.contextSource.create({ data: { workspaceId: ws.id, fetchedAt: new Date(), ...data } })
    return apiOk({ source: created })
  }

  if (action === 'resolve_conflict') {
    const c = body.conflict
    await db.contextConflict.update({ where: { id: c.id, workspaceId: ws.id }, data: { resolved: true, resolvedSourceId: c.resolvedSourceId || null } })
    return apiOk({ ok: true })
  }

  return apiError('Unknown action', 400)
}

// DELETE
export async function DELETE(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const url = new URL(req.url)
  const type = url.searchParams.get('type')
  const id = url.searchParams.get('id')
  if (!type || !id) return apiError('type and id required', 400)
  const where = { id, workspaceId: ws.id } as any
  if (type === 'product') await db.product.deleteMany({ where })
  else if (type === 'policy') await db.policy.deleteMany({ where })
  else if (type === 'faq') await db.faq.deleteMany({ where })
  else if (type === 'rule') await db.businessRule.deleteMany({ where })
  else if (type === 'source') await db.contextSource.deleteMany({ where })
  else return apiError('Unknown type', 400)
  return apiOk({ ok: true })
}

function safe(s: string | null): any {
  if (!s) return null
  try { return JSON.parse(s) } catch { return null }
}
