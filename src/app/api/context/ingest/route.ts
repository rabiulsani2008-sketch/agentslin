import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'
import { generateJSON } from '@/lib/ai/gateway'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// Ingest: website URL (fetch + extract), text manual, CSV/JSON bulk
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const { mode } = body

  if (mode === 'website') return ingestWebsite(ws.id, body.url, user.id)
  if (mode === 'smart_crawl') return smartCrawl(ws.id, body.url, user.id)
  if (mode === 'manual_text') return ingestManualText(ws.id, body.name, body.text, user.id)
  if (mode === 'csv_products') return ingestCsvProducts(ws.id, body.name, body.text, user.id)
  return apiError('Unknown ingestion mode', 400)
}

// Smart crawl — fetches homepage, finds relevant links (about, contact, products, FAQ, policy),
// crawls up to 5 pages, and extracts structured business info using AI.
async function smartCrawl(workspaceId: string, url: string, userId: string) {
  if (!url || !/^https?:\/\//.test(url)) return apiError('A valid http(s) URL is required', 400)
  // SSRF protection: validate URL doesn't point to private/internal addresses
  const ssrfCheck = validateUrl(url)
  if (!ssrfCheck.ok) return apiError(ssrfCheck.reason || 'URL not allowed', 400)
  const source = await db.contextSource.create({
    data: { workspaceId, name: `Smart crawl: ${url}`, type: 'website', uri: url, priority: 50, status: 'processing' },
  })
  try {
    // 1. Fetch homepage
    const homeRes = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'AgentsLIN/1.0 (+support)' }, signal: AbortSignal.timeout(15000) })
    if (!homeRes.ok) {
      await db.contextSource.update({ where: { id: source.id }, data: { status: 'error', notes: `HTTP ${homeRes.status}` } })
      return apiOk({ source, error: `Website returned HTTP ${homeRes.status}` })
    }
    const homeHtml = await homeRes.text()
    const homeText = stripHtml(homeHtml).slice(0, 8000)

    // 2. Find relevant sub-pages (about, contact, faq, policy, shipping, returns)
    const relevantLinks = extractRelevantLinks(homeHtml, url)
    const pagesToCrawl = relevantLinks.slice(0, 4) // max 4 additional pages

    // 3. Crawl sub-pages
    const pageTexts: string[] = [homeText]
    for (const pageUrl of pagesToCrawl) {
      try {
        const pageRes = await fetch(pageUrl, { redirect: 'follow', headers: { 'User-Agent': 'AgentsLIN/1.0 (+support)' }, signal: AbortSignal.timeout(10000) })
        if (pageRes.ok) {
          const pageHtml = await pageRes.text()
          pageTexts.push(stripHtml(pageHtml).slice(0, 5000))
        }
      } catch { /* skip failed pages */ }
    }

    // 4. Use AI to extract structured business info from all pages
    const allText = pageTexts.join('\n\n--- PAGE BREAK ---\n\n').slice(0, 20000)
    const sys = `You are a smart business information extractor. Analyze the text from multiple website pages and extract structured business information. Return JSON:
{
  "business": { "name"?, "type"?, "description"?, "location"?, "businessHours"?, "email"?, "phone"?, "address"?, "currency"? },
  "products": [{ "name", "category"?, "description"?, "price"?, "currency"?, "availability"? }],
  "policies": [{ "type": "returns|refunds|delivery|shipping|warranty|payment|cancellation", "title", "content", "region"? }],
  "faqs": [{ "question", "answer" }]
}
Only include fields clearly stated. Do not invent. If empty, return empty arrays.`
    const parsed = await generateJSON(sys, `Website: ${url}\n\nText from ${pageTexts.length} pages:\n"""\n${allText}\n"""`)

    let created = { policies: 0, faqs: 0, products: 0, business: false }
    if (parsed) {
      if (parsed.business && Object.keys(parsed.business).length) {
        const b = parsed.business
        await db.businessProfile.upsert({
          where: { workspaceId },
          create: { workspaceId, name: b.name || url, type: b.type || null, description: b.description || null, location: b.location || null, businessHours: b.businessHours || null, email: b.email || null, phone: b.phone || null, address: b.address || null, currency: b.currency || 'USD' },
          update: { ...(b.name ? { name: b.name } : {}), ...(b.type ? { type: b.type } : {}), ...(b.description ? { description: b.description } : {}), ...(b.businessHours ? { businessHours: b.businessHours } : {}), ...(b.email ? { email: b.email } : {}), ...(b.phone ? { phone: b.phone } : {}), ...(b.address ? { address: b.address } : {}) },
        })
        created.business = true
      }
      if (Array.isArray(parsed.policies)) for (const p of parsed.policies.slice(0, 15)) { await db.policy.create({ data: { workspaceId, sourceId: source.id, type: p.type || 'general', title: p.title || 'Policy', content: p.content || '', region: p.region || null } }); created.policies++ }
      if (Array.isArray(parsed.faqs)) for (const f of parsed.faqs.slice(0, 15)) { await db.faq.create({ data: { workspaceId, sourceId: source.id, question: f.question || '', answer: f.answer || '', tags: JSON.stringify([]) } }); created.faqs++ }
      if (Array.isArray(parsed.products)) for (const p of parsed.products.slice(0, 20)) { await db.product.create({ data: { workspaceId, sourceId: source.id, name: p.name, category: p.category || null, description: p.description || null, price: p.price ? Number(p.price) : null, currency: p.currency || 'USD', availability: p.availability || null } }); created.products++ }
    }

    const totalPages = pageTexts.length
    await db.contextSource.update({ where: { id: source.id }, data: { status: 'active', itemCount: created.policies + created.faqs + created.products, notes: `Crawled ${totalPages} pages from ${url}` } })
    await db.auditLog.create({ data: { userId, workspaceId, action: 'context.smartcrawl', entity: 'contextSource', entityId: source.id, meta: JSON.stringify({ ...created, pages: totalPages }) } })
    return apiOk({ source, created, pagesCrawled: totalPages })
  } catch (e: any) {
    await db.contextSource.update({ where: { id: source.id }, data: { status: 'error', notes: e?.message || 'crawl failed' } })
    return apiOk({ source, error: 'We couldn\'t crawl that website right now. Check the URL and try again.' })
  }
}

// SSRF protection: validate URL doesn't point to private/internal addresses
function validateUrl(url: string): { ok: boolean; reason?: string } {
  try {
    const parsed = new URL(url)
    // Only allow http/https
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, reason: 'Only http/https URLs are allowed' }
    }
    const hostname = parsed.hostname.toLowerCase()
    // Block private/internal IPs and hostnames
    const blocked = [
      'localhost', '127.0.0.1', '0.0.0.0', '::1',
      '169.254.169.254', // cloud metadata
      'metadata.google.internal',
    ]
    if (blocked.includes(hostname)) return { ok: false, reason: 'Internal addresses are not allowed' }
    // Block private IP ranges
    if (/^10\./.test(hostname) || /^192\.168\./.test(hostname) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(hostname)) {
      return { ok: false, reason: 'Private IP ranges are not allowed' }
    }
    // Block common internal TLDs
    if (hostname.endsWith('.internal') || hostname.endsWith('.local') || hostname.endsWith('.localhost')) {
      return { ok: false, reason: 'Internal hostnames are not allowed' }
    }
    return { ok: true }
  } catch {
    return { ok: false, reason: 'Invalid URL format' }
  }
}

// Extract relevant links from HTML (about, contact, faq, policy, etc.)
function extractRelevantLinks(html: string, baseUrl: string): string[] {
  const links: string[] = []
  const linkRegex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([^<]*)<\/a>/gi
  let match
  const keywords = ['about', 'contact', 'faq', 'policy', 'policies', 'shipping', 'returns', 'refund', 'terms', 'privacy', 'product', 'shop', 'store', 'pricing', 'support', 'help']
  while ((match = linkRegex.exec(html)) !== null) {
    const href = match[1]
    const text = match[2].toLowerCase()
    // Check if link text or href contains relevant keywords
    const isRelevant = keywords.some(k => text.includes(k) || href.toLowerCase().includes(k))
    if (!isRelevant) continue
    // Resolve relative URLs
    try {
      const fullUrl = new URL(href, baseUrl).toString()
      if (fullUrl.startsWith('http') && !links.includes(fullUrl)) links.push(fullUrl)
    } catch { /* skip invalid URLs */ }
  }
  return links
}

async function ingestManualText(workspaceId: string, name: string, text: string, userId: string) {
  if (!text || text.length < 10) return apiError('Text too short', 400)
  const source = await db.contextSource.create({
    data: { workspaceId, name: name || 'Manual text', type: 'manual', uri: null, priority: 55, status: 'active', fetchedAt: new Date(), notes: text.slice(0, 200) },
  })
  const sys = `You extract structured business information from raw text and return JSON. Schema:
{
  "business": { "name"?, "type"?, "description"?, "location"?, "businessHours"?, "email"?, "phone"?, "address"?, "currency"? },
  "policies": [{ "type": "returns|refunds|delivery|shipping|warranty|payment|cancellation", "title": "...", "content": "...", "region"? }],
  "faqs": [{ "question": "...", "answer": "..." }],
  "rules": [{ "type": "must|must_not|escalate|approve", "title": "...", "content": "..." }]
}
Only include fields you can clearly infer. If a section is empty, return an empty array. Do not invent.`
  const parsed = await generateJSON(sys, `Text:\n"""\n${text.slice(0, 8000)}\n"""`)
  let created = { policies: 0, faqs: 0, rules: 0, business: false }
  if (parsed) {
    if (parsed.business && Object.keys(parsed.business).length) {
      const b = parsed.business
      await db.businessProfile.upsert({
        where: { workspaceId },
        create: {
          workspaceId,
          name: b.name || name || 'My Business',
          type: b.type || null, description: b.description || null, location: b.location || null,
          businessHours: b.businessHours || null, email: b.email || null, phone: b.phone || null,
          address: b.address || null, currency: b.currency || 'USD',
        },
        update: {
          ...(b.type ? { type: b.type } : {}),
          ...(b.description ? { description: b.description } : {}),
          ...(b.location ? { location: b.location } : {}),
          ...(b.businessHours ? { businessHours: b.businessHours } : {}),
          ...(b.email ? { email: b.email } : {}),
          ...(b.phone ? { phone: b.phone } : {}),
          ...(b.address ? { address: b.address } : {}),
        },
      })
      created.business = true
    }
    if (Array.isArray(parsed.policies)) for (const p of parsed.policies.slice(0, 20)) { await db.policy.create({ data: { workspaceId, sourceId: source.id, type: p.type || 'general', title: p.title || 'Policy', content: p.content || '', region: p.region || null } }); created.policies++ }
    if (Array.isArray(parsed.faqs)) for (const f of parsed.faqs.slice(0, 20)) { await db.faq.create({ data: { workspaceId, sourceId: source.id, question: f.question || '', answer: f.answer || '', tags: JSON.stringify([]) } }); created.faqs++ }
    if (Array.isArray(parsed.rules)) for (const r of parsed.rules.slice(0, 20)) { await db.businessRule.create({ data: { workspaceId, sourceId: source.id, type: r.type || 'must', title: r.title || 'Rule', content: r.content || '', active: true } }); created.rules++ }
  }
  await db.contextSource.update({ where: { id: source.id }, data: { itemCount: created.policies + created.faqs + created.rules } })
  await db.auditLog.create({ data: { userId, workspaceId, action: 'context.ingest.manual', entity: 'contextSource', entityId: source.id, meta: JSON.stringify(created) } })
  return apiOk({ source, created })
}

async function ingestCsvProducts(workspaceId: string, name: string, text: string, userId: string) {
  if (!text) return apiError('Empty CSV', 400)
  const source = await db.contextSource.create({
    data: { workspaceId, name: name || 'CSV upload', type: 'catalog', uri: null, priority: 70, status: 'active', fetchedAt: new Date() },
  })
  const rows = parseCsv(text)
  if (rows.length < 2) return apiOk({ source, created: { products: 0 } })
  const headers = rows[0].map((h) => h.trim().toLowerCase())
  let count = 0
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]
    if (!r.length || (r.length === 1 && !r[0])) continue
    const get = (keys: string[]) => {
      for (const k of keys) {
        const idx = headers.findIndex((h) => h === k || h.includes(k))
        if (idx >= 0 && r[idx]) return r[idx].trim()
      }
      return null
    }
    const nameV = get(['name', 'product', 'title'])
    if (!nameV) continue
    const priceV = get(['price', 'cost'])
    await db.product.create({
      data: {
        workspaceId, sourceId: source.id,
        name: nameV,
        category: get(['category', 'type']),
        description: get(['description', 'desc']),
        price: priceV ? Number(priceV.replace(/[^0-9.]/g, '')) || null : null,
        currency: get(['currency']) || 'USD',
        availability: get(['availability', 'stock', 'status'])?.toLowerCase().includes('out') ? 'out_of_stock' : get(['availability', 'stock'])?.toLowerCase().includes('limit') ? 'limited' : 'in_stock',
        variants: null, attributes: null,
      },
    })
    count++
  }
  await db.contextSource.update({ where: { id: source.id }, data: { itemCount: count } })
  await db.auditLog.create({ data: { userId, workspaceId, action: 'context.ingest.csv', entity: 'contextSource', entityId: source.id, meta: JSON.stringify({ products: count }) } })
  return apiOk({ source, created: { products: count } })
}

async function ingestWebsite(workspaceId: string, url: string, userId: string) {
  if (!url || !/^https?:\/\//.test(url)) return apiError('A valid http(s) URL is required', 400)
  // SSRF protection: block internal/private IP ranges and localhost
  try {
    const parsed = new URL(url)
    const hostname = parsed.hostname.toLowerCase()
    if (hostname === 'localhost' || hostname === '0.0.0.0' || hostname.startsWith('127.') || hostname.startsWith('10.') ||
        hostname.startsWith('192.168.') || hostname.startsWith('169.254.') || hostname.startsWith('172.16.') ||
        hostname.startsWith('172.17.') || hostname.startsWith('172.18.') || hostname.startsWith('172.19.') ||
        hostname.startsWith('172.2') || hostname.startsWith('172.3') || hostname === 'metadata.google.internal' ||
        hostname.endsWith('.internal') || hostname.endsWith('.local')) {
      return apiError('URLs pointing to internal or private addresses are not allowed', 400)
    }
  } catch { return apiError('Invalid URL', 400) }

  const source = await db.contextSource.create({
    data: { workspaceId, name: url, type: 'website', uri: url, priority: 40, status: 'processing', fetchedAt: new Date() },
  })
  try {
    const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'RoboForcesBot/1.0 (+support)' }, signal: AbortSignal.timeout(15000) })
    if (!res.ok) {
      await db.contextSource.update({ where: { id: source.id }, data: { status: 'error', notes: `HTTP ${res.status}` } })
      return apiOk({ source, error: `Website returned HTTP ${res.status}` })
    }
    const html = await res.text()
    const text = stripHtml(html).slice(0, 12000)
    const sys = `Extract structured business information from a website's visible text. Return JSON { business: {...}, policies: [...], faqs: [...] }. Only infer what is clearly stated. Do not invent.`
    const parsed = await generateJSON(sys, `URL: ${url}\nText:\n"""\n${text}\n"""`)
    let created = { policies: 0, faqs: 0, business: false }
    if (parsed) {
      if (parsed.business && parsed.business.name) {
        await db.businessProfile.upsert({
          where: { workspaceId },
          create: { workspaceId, name: parsed.business.name, description: parsed.business.description || null, location: parsed.business.location || null, email: parsed.business.email || null, phone: parsed.business.phone || null, address: parsed.business.address || null, currency: parsed.business.currency || 'USD' },
          update: { name: parsed.business.name },
        })
        created.business = true
      }
      if (Array.isArray(parsed.policies)) for (const p of parsed.policies.slice(0, 10)) { await db.policy.create({ data: { workspaceId, sourceId: source.id, type: p.type || 'general', title: p.title || 'Policy', content: p.content || '' } }); created.policies++ }
      if (Array.isArray(parsed.faqs)) for (const f of parsed.faqs.slice(0, 10)) { await db.faq.create({ data: { workspaceId, sourceId: source.id, question: f.question || '', answer: f.answer || '', tags: JSON.stringify([]) } }); created.faqs++ }
    }
    await db.contextSource.update({ where: { id: source.id }, data: { status: 'active', itemCount: created.policies + created.faqs, notes: text.slice(0, 200) } })
    await db.auditLog.create({ data: { userId, workspaceId, action: 'context.ingest.website', entity: 'contextSource', entityId: source.id, meta: JSON.stringify(created) } })
    return apiOk({ source, created })
  } catch (e: any) {
    await db.contextSource.update({ where: { id: source.id }, data: { status: 'error', notes: e?.message || 'fetch failed' } })
    return apiOk({ source, error: 'We couldn\'t connect to that website right now. Check the URL and try again.' })
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else inQuotes = false
      } else field += ch
    } else {
      if (ch === '"') inQuotes = true
      else if (ch === ',') { row.push(field); field = '' }
      else if (ch === '\n' || ch === '\r') {
        if (field || row.length) { row.push(field); rows.push(row); row = []; field = '' }
        if (ch === '\r' && text[i + 1] === '\n') i++
      } else field += ch
    }
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}
