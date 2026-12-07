import { getCurrentUser } from '@/lib/session'
import { apiOk, apiError, getBody } from '@/lib/api'
import { webSearch, readWebPage } from '@/lib/ai/gateway'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// POST /api/ai/research — real web search + page reading (built-in gateway).
// Authenticated. Used by the context workbench for live research and URL scraping.
// Body: { query?: string, url?: string, read?: boolean }
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const body = await getBody(req)
  const { query, url, read } = body as { query?: string; url?: string; read?: boolean }

  // URL mode: scrape a single page with the page reader (handles JS-heavy pages plain fetch misses)
  if (url) {
    if (!/^https?:\/\//.test(url)) return apiError('A valid http(s) URL is required', 400)
    const page = await readWebPage(url)
    if (!page) return apiError('Could not read that page. It may be blocking automated access.', 422)
    return apiOk({ page })
  }

  // Search mode: web search (+ optionally read the top result for full content)
  if (!query || typeof query !== 'string') return apiError('query or url required', 400)
  const results = await webSearch(query.slice(0, 300), 6)
  let topPage: { title: string; text: string; url: string } | null = null
  if (read && results[0]?.url) {
    topPage = await readWebPage(results[0].url)
  }
  return apiOk({ results, topPage })
}
