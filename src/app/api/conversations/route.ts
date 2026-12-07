import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'
import { runAgent, runAgentStream } from '@/lib/agent/pipeline'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: list conversations (optionally one detail)
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const id = qs(req, 'id')
  if (id) {
    const conv = await db.conversation.findFirst({
      where: { id, workspaceId: ws.id },
      include: { messages: { orderBy: { createdAt: 'asc' } }, customer: true, agent: true },
    })
    if (!conv) return apiError('Conversation not found', 404)
    return apiOk({ conversation: conv })
  }
  const conversations = await db.conversation.findMany({
    where: { workspaceId: ws.id },
    orderBy: { updatedAt: 'desc' },
    take: 100,
    include: { customer: true, agent: true, _count: { select: { messages: true } } },
  })
  return apiOk({ conversations })
}

// POST: send a customer message (from test preview or staff simulating), get AI reply.
// If conversationId is "__new__" or not found, creates a new test conversation.
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const body = await getBody(req)
  const { conversationId, message, stream } = body as { conversationId: string; message: string; stream?: boolean }

  let conv = conversationId && conversationId !== '__new__'
    ? await db.conversation.findFirst({ where: { id: conversationId, workspaceId: ws.id }, include: { messages: { orderBy: { createdAt: 'asc' }, take: 12 } } })
    : null

  if (!conv) {
    // create a new test conversation with the workspace's agent
    const agent = await db.agent.findFirst({ where: { workspaceId: ws.id } })
    if (!agent) return apiError('Generate and publish an agent first', 404)
    conv = await db.conversation.create({
      data: {
        workspaceId: ws.id, agentId: agent.id, status: 'active', handledBy: 'ai',
        title: `Live test · ${message.slice(0, 50)}`,
        externalSessionId: 'test_' + Math.random().toString(36).slice(2),
      },
      include: { messages: [] as any },
    })
  }
  if (!conv.agentId) return apiError('No agent attached', 400)

  await db.message.create({ data: { conversationId: conv.id, role: 'customer', content: message } })

  const history = conv.messages
    .filter((m) => m.role === 'customer' || m.role === 'ai')
    .map((m) => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.content } as const))

  if (stream) {
    const encoder = new TextEncoder()
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const ev of runAgentStream({ workspaceId: ws.id, agentId: conv.agentId!, conversationId: conv.id, customerMessage: message, history })) {
            if (ev.type === 'chunk' && ev.content) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'chunk', content: ev.content })}\n\n`))
            } else if (ev.type === 'done' && ev.meta) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done', meta: { decision: ev.meta.decision, sourcesUsed: ev.meta.sourcesUsed, context: { products: ev.meta.context?.products.map((p) => p.name), policies: ev.meta.context?.policies.map((p) => `${p.type}: ${p.title}`), rules: ev.meta.context?.rules.map((r) => r.title), conflicts: ev.meta.context?.conflicts.map((c) => c.topic) }, messageId: ev.meta.messageId } })}\n\n`))
            }
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'end', conversationId: conv.id })}\n\n`))
          controller.close()
        } catch (e: any) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'error', message: e?.message || 'error' })}\n\n`))
          controller.close()
        }
      },
    })
    return new Response(readable, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' } })
  }

  const r = await runAgent({ workspaceId: ws.id, agentId: conv.agentId, conversationId: conv.id, customerMessage: message, history })
  return apiOk({ reply: r.content, decision: r.decision, sourcesUsed: r.sourcesUsed, context: r.context, messageId: r.messageId })
}

// PUT: staff takeover / status change / human reply
export async function PUT(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const body = await getBody(req)
  const { conversationId, action, content, status } = body as { conversationId: string; action: 'takeover' | 'release' | 'reply' | 'resolve' | 'close'; content?: string; status?: string }

  const conv = await db.conversation.findFirst({ where: { id: conversationId, workspaceId: ws.id } })
  if (!conv) return apiError('Conversation not found', 404)

  if (action === 'takeover') {
    await db.conversation.update({ where: { id: conv.id }, data: { handledBy: 'human', status: 'escalated' } })
    await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: 'conversation.takeover', entity: 'conversation', entityId: conv.id } })
  } else if (action === 'release') {
    await db.conversation.update({ where: { id: conv.id }, data: { handledBy: 'ai', status: 'active' } })
  } else if (action === 'reply') {
    if (!content) return apiError('Content required', 400)
    await db.message.create({ data: { conversationId: conv.id, role: 'human', content, humanAuthorId: user.id } })
    await db.conversation.update({ where: { id: conv.id }, data: { status: 'active', handledBy: 'human' } })
  } else if (action === 'resolve') {
    await db.conversation.update({ where: { id: conv.id }, data: { status: 'resolved' } })
  } else if (action === 'close') {
    await db.conversation.update({ where: { id: conv.id }, data: { status: 'closed' } })
  }
  const updated = await db.conversation.findFirst({ where: { id: conv.id }, include: { messages: { orderBy: { createdAt: 'asc' } }, customer: true } })
  return apiOk({ conversation: updated })
}
