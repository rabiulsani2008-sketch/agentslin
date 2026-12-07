import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: global search across products, policies, FAQs, rules.
// ?q=<query> returns matching items grouped by type.
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const url = new URL(req.url)
  const q = (url.searchParams.get('q') || '').trim().toLowerCase()
  if (!q || q.length < 2) return apiOk({ results: { products: [], policies: [], faqs: [], rules: [] }, total: 0 })

  const [products, policies, faqs, rules] = await Promise.all([
    db.product.findMany({ where: { workspaceId: ws.id }, include: { source: true } }),
    db.policy.findMany({ where: { workspaceId: ws.id }, include: { source: true } }),
    db.faq.findMany({ where: { workspaceId: ws.id }, include: { source: true } }),
    db.businessRule.findMany({ where: { workspaceId: ws.id } }),
  ])

  const match = (text: string | null | undefined) => !!text && text.toLowerCase().includes(q)

  const matchedProducts = products
    .filter((p) => match(p.name) || match(p.category) || match(p.description) || (p.price != null && String(p.price).includes(q)))
    .slice(0, 8)
    .map((p) => ({ id: p.id, type: 'product' as const, title: p.name, subtitle: p.category ?? undefined, excerpt: p.description?.slice(0, 120) ?? undefined, meta: p.price != null ? `${p.currency} ${p.price}` : undefined }))

  const matchedPolicies = policies
    .filter((p) => match(p.title) || match(p.content) || match(p.type))
    .slice(0, 6)
    .map((p) => ({ id: p.id, type: 'policy' as const, title: p.title, subtitle: p.type, excerpt: p.content.slice(0, 140), meta: p.region ?? undefined }))

  const matchedFaqs = faqs
    .filter((f) => match(f.question) || match(f.answer))
    .slice(0, 6)
    .map((f) => ({ id: f.id, type: 'faq' as const, title: f.question, excerpt: f.answer.slice(0, 140) }))

  const matchedRules = rules
    .filter((r) => match(r.title) || match(r.content) || match(r.type))
    .slice(0, 6)
    .map((r) => ({ id: r.id, type: 'rule' as const, title: r.title, subtitle: r.type, excerpt: r.content.slice(0, 140) }))

  const total = matchedProducts.length + matchedPolicies.length + matchedFaqs.length + matchedRules.length

  return apiOk({
    results: {
      products: matchedProducts,
      policies: matchedPolicies,
      faqs: matchedFaqs,
      rules: matchedRules,
    },
    total,
  })
}
