import { db } from '@/lib/db'
import { runAgent, runAgentStream } from '@/lib/agent/pipeline'
import { getBody } from '@/lib/api'
import { rateLimitByIp } from '@/lib/rate-limit'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

// CORS headers applied to every widget response so the embeddable widget works
// on any third-party domain. The widget is public + read-only by design.
const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
}

function corsJson(error: string, status: number) {
  return new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } })
}

// Public widget endpoint. Identified by deployment publicKey — never exposes workspace/agent IDs.
// POST /api/widget/chat?pk=<publicKey>
export async function POST(req: Request) {
  const url = new URL(req.url)
  const pk = url.searchParams.get('pk')
  if (!pk) return corsJson('Missing public key', 400)

  // Rate limit: 30 widget messages per IP per 10 minutes (prevents AI cost abuse)
  const rl = rateLimitByIp(req, `widget:${pk}`, 30, 10 * 60 * 1000)
  if (!rl.allowed) return corsJson('Rate limit exceeded. Please try again shortly.', 429)

  const deployment = await db.deployment.findUnique({
    where: { publicKey: pk },
    include: { agent: true, workspace: true },
  })
  // The deployment must be published AND have a published agent attached —
  // otherwise visitors see a clean 404 instead of a broken half-live widget.
  if (!deployment || deployment.status !== 'published' || !deployment.agent || deployment.agent.status !== 'published') {
    return corsJson('Widget not available', 404)
  }

  const body = await getBody(req)
  const { message, sessionId, customerName, stream } = body as { message: string; sessionId?: string; customerName?: string; stream?: boolean }

  if (!message || typeof message !== 'string' || message.trim().length === 0) return corsJson('message required', 400)
  // Cap message length to protect against abuse.
  const safeMessage = message.slice(0, 2000)

  const workspaceId = deployment.workspaceId
  const agentId = deployment.agent.id

  // Find or create a conversation for the session
  let conversation = sessionId ? await db.conversation.findFirst({ where: { workspaceId, externalSessionId: sessionId } }) : null
  if (!conversation) {
    let customer: { id: string } | null = null
    if (customerName) {
      customer = await db.customer.create({ data: { workspaceId, name: String(customerName).slice(0, 120), metadata: JSON.stringify({ source: 'widget' }) } })
    }
    conversation = await db.conversation.create({
      data: {
        workspaceId, agentId, customerId: customer?.id ?? null,
        externalSessionId: sessionId || cryptoRandom(),
        status: 'active', handledBy: 'ai',
        title: safeMessage.slice(0, 60),
      },
    })
  }

  // load recent history
  const history = (await db.message.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: 'asc' }, take: 12 }))
    .filter((m) => m.role === 'customer' || m.role === 'ai')
    .map((m) => ({ role: (m.role === 'ai' ? 'assistant' : 'user') as 'assistant' | 'user', content: m.content }))

  await db.message.create({ data: { conversationId: conversation.id, role: 'customer', content: safeMessage } })

  if (stream) {
    const encoder = new TextEncoder()
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const ev of runAgentStream({ workspaceId, agentId, conversationId: conversation!.id, customerMessage: safeMessage, history })) {
            if (ev.type === 'chunk' && ev.content) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'chunk', content: ev.content })}\n\n`))
            } else if (ev.type === 'done' && ev.meta) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done', meta: { decision: ev.meta.decision, escalated: ev.meta.decision === 'escalate', messageId: ev.meta.messageId } })}\n\n`))
            }
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'end', sessionId: conversation!.externalSessionId })}\n\n`))
          controller.close()
        } catch (e: any) {
          // Map internal errors to friendly, visitor-safe messages. The widget
          // surfaces these in its error banner, so they must never leak stack
          // traces, API keys, or internal identifiers.
          const raw = String(e?.message || '')
          const msg = raw.includes('API key') || raw.includes('provider') || raw.includes('401') || raw.includes('403')
            ? 'The AI service is temporarily unavailable. Please try again in a moment.'
            : raw.includes('timeout') || raw.includes('aborted')
            ? 'The response took too long. Please try again.'
            : 'The agent is temporarily unavailable. Please try again in a moment.'
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message: msg })}\n\n`))
          controller.close()
        }
      },
    })
    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        ...CORS_HEADERS,
        'X-Accel-Buffering': 'no',
      }
    })
  }

  try {
    const r = await runAgent({ workspaceId, agentId, conversationId: conversation.id, customerMessage: safeMessage, history })
    return Response.json({
      reply: r.content,
      decision: r.decision,
      escalated: r.decision === 'escalate',
      sessionId: conversation.externalSessionId,
    }, { headers: CORS_HEADERS })
  } catch (e: any) {
    // Non-streaming fallback: return a friendly JSON error with CORS headers.
    return corsJson('The agent is temporarily unavailable. Please try again in a moment.', 503)
  }
}

// OPTIONS for CORS preflight
export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      'Access-Control-Max-Age': '86400',
    }
  })
}

function cryptoRandom() {
  return 'w_' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}
