import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: export conversations as CSV or JSON
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const url = new URL(req.url)
  const format = url.searchParams.get('format') || 'json'
  const conversationId = url.searchParams.get('conversationId')

  if (conversationId) {
    // export single conversation with messages
    const conv = await db.conversation.findFirst({
      where: { id: conversationId, workspaceId: ws.id },
      include: { messages: { orderBy: { createdAt: 'asc' } }, customer: true, agent: true },
    })
    if (!conv) return apiError('Conversation not found', 404)
    if (format === 'csv') {
      const rows: string[] = ['timestamp,role,content,decision,sources']
      for (const m of conv.messages) {
        rows.push([
          new Date(m.createdAt).toISOString(),
          m.role,
          csvEscape(m.content),
          m.decision || '',
          m.sourcesUsed ? csvEscape(m.sourcesUsed) : '',
        ].join(','))
      }
      return new Response(rows.join('\n'), { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="conversation-${conversationId}.csv"` } })
    }
    return Response.json({ conversation: conv }, { headers: { 'Content-Disposition': `attachment; filename="conversation-${conversationId}.json"` } })
  }

  // export all conversations summary
  const conversations = await db.conversation.findMany({
    where: { workspaceId: ws.id },
    include: { customer: true, agent: true, _count: { select: { messages: true } } },
    orderBy: { updatedAt: 'desc' },
  })

  if (format === 'csv') {
    const rows: string[] = ['id,title,status,handledBy,customer,messageCount,createdAt,updatedAt']
    for (const c of conversations) {
      rows.push([
        c.id,
        csvEscape(c.title || ''),
        c.status,
        c.handledBy,
        csvEscape(c.customer?.name || c.customer?.email || 'Anonymous'),
        String(c._count.messages),
        new Date(c.createdAt).toISOString(),
        new Date(c.updatedAt).toISOString(),
      ].join(','))
    }
    return new Response(rows.join('\n'), { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="conversations-${ws.slug}.csv"` } })
  }

  return Response.json({ conversations }, { headers: { 'Content-Disposition': `attachment; filename="conversations-${ws.slug}.json"` } })
}

function csvEscape(s: string): string {
  if (!s) return ''
  const needs = /["\n,]/.test(s)
  const escaped = s.replace(/"/g, '""')
  return needs ? `"${escaped}"` : escaped
}
