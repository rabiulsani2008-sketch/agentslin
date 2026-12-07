// Agent pipeline — the production AI request pipeline.
// Implements the focused-context agent flow: authenticate -> identify workspace/agent
// -> assemble context -> guardrails -> model call -> validate -> escalation decision
// -> persist -> usage accounting.

import { db } from '@/lib/db'
import { generate, generateStream, modelConfigForTier, webSearch, type QualityTier, type ModelConfig, type ChatMessage } from '@/lib/ai/gateway'
import { assembleContext, buildAgentSystemPrompt, type FocusedContext } from '@/lib/context/engine'

// Web research: enabled when the agent's capabilities mention web search and
// the message looks like it needs fresh/external information (or no business context matched).
const FRESH_INFO_PATTERN = /\b(latest|today|current|currently|now|recent|recently|news|this (week|month|year)|2024|2025|2026|price of|update(d)?|new (product|collection|stock)|restock)\b/i

function agentCanWebSearch(agent: { capabilities?: string | null }): boolean {
  try {
    const caps: string[] = agent.capabilities ? JSON.parse(agent.capabilities) : []
    return caps.some((c) => /search.*web|web.*search|live information|fresh information/i.test(c))
  } catch { return false }
}

function contextIsEmpty(context: FocusedContext): boolean {
  return context.products.length === 0 && context.policies.length === 0 && context.faqs.length === 0 && context.rules.length === 0
}

async function researchForMessage(
  agent: { capabilities?: string | null },
  context: FocusedContext,
  customerMessage: string,
): Promise<{ query: string; results: Array<{ url: string; name: string; snippet: string; host: string }> } | null> {
  if (!agentCanWebSearch(agent)) return null
  const needsFresh = FRESH_INFO_PATTERN.test(customerMessage)
  if (!needsFresh && !contextIsEmpty(context)) return null // business context already answers this
  const results = await webSearch(customerMessage.slice(0, 200), 4)
  if (results.length === 0) return null
  return { query: customerMessage.slice(0, 200), results }
}

function webResearchPromptBlock(research: NonNullable<Awaited<ReturnType<typeof researchForMessage>>>): string {
  const lines = research.results.map((r) => `- ${r.name} (${r.host}): ${r.snippet}`).join('\n')
  return `\n\nLIVE WEB RESULTS (from a real-time web search — external, not business-verified; use only if helpful and mention the source name):\n${lines}`
}

export interface AgentRunInput {
  workspaceId: string
  agentId: string
  conversationId?: string
  customerMessage: string
  history?: Array<{ role: 'user' | 'assistant'; content: string }>
  stream?: boolean
}

export interface AgentRunResult {
  content: string
  decision: 'answer' | 'uncertain' | 'escalate' | 'refuse'
  context: FocusedContext
  sourcesUsed: FocusedContext['sourcesUsed']
  tokensIn: number
  tokensOut: number
  model: string
  messageId?: string
}

// Heuristic post-processing: detect escalation / uncertainty from the response.
function classifyDecision(content: string, context: FocusedContext): 'answer' | 'uncertain' | 'escalate' | 'refuse' {
  const c = content.toLowerCase()
  if (/escalat|connect you (with|to)|support team|human (agent|support|representative)|forwarding this|flagged this/i.test(c)) return 'escalate'
  if (context.conflicts.length > 0 && /couldn't|could not|not sure|unable to verify|don't have/i.test(c)) return 'uncertain'
  if (/couldn't verify|could not verify|not available (to|in) the|don't have that information|unable to (find|verify)/i.test(c)) return 'uncertain'
  if (/i can'?t help with|i won'?t|against policy/i.test(c)) return 'refuse'
  return 'answer'
}

// Estimate cost per tier (illustrative MVP accounting)
function estimateCostUsd(tier: QualityTier, tokensIn: number, tokensOut: number): number {
  const per1k = { fast: { in: 0.0001, out: 0.0002 }, balanced: { in: 0.0003, out: 0.0006 }, premium: { in: 0.0008, out: 0.0016 } }
  const p = per1k[tier]
  return (tokensIn / 1000) * p.in + (tokensOut / 1000) * p.out
}

export async function runAgent(input: AgentRunInput): Promise<AgentRunResult> {
  const startTime = Date.now()
  const agent = await db.agent.findFirst({ where: { id: input.agentId, workspaceId: input.workspaceId } })
  if (!agent) throw new Error('AGENT_NOT_FOUND')

  const tier = (agent.qualityTier as QualityTier) || 'balanced'
  const config: ModelConfig = {
    provider: agent.modelProvider || 'zai-gw',
    model: agent.modelName || 'glm-4-plus',
    fallback: agent.fallbackModel || undefined,
    temperature: agent.temperature ?? 0.4,
    outputLimit: agent.outputLimit ?? 800,
  }

  // Assemble focused context (+ optional live web research)
  const context = await assembleContext(input.workspaceId, input.customerMessage)
  const research = await researchForMessage(agent, context, input.customerMessage).catch(() => null)
  const intent = context.products.length > 0 || context.policies.length > 0 ? 'contextual' : 'general'
  const systemPrompt = buildAgentSystemPrompt(agent, context) + (research ? webResearchPromptBlock(research) : '')

  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...(input.history ?? []).map((h) => ({ role: h.role, content: h.content } as ChatMessage)),
    { role: 'user', content: input.customerMessage },
  ]

  let result: { content: string; tokensIn: number; tokensOut: number; model: string; provider?: string }
  let outcome: 'success' | 'error' = 'success'
  let errorMessage: string | null = null

  try {
    result = await generate({ messages, temperature: config.temperature, maxTokens: config.outputLimit }, config)
  } catch (err: any) {
    outcome = 'error'
    errorMessage = err?.message || 'AI generation failed'
    // Log error to ErrorLog
    await db.errorLog.create({ data: { category: 'ai', workspaceId: input.workspaceId || undefined, message: errorMessage || 'Unknown error', details: JSON.stringify({ agentId: agent.id, customerMessage: input.customerMessage.slice(0, 200) }) } }).catch(() => {})
    throw err
  }

  const latencyMs = Date.now() - startTime
  const decision = classifyDecision(result.content, context)
  const costUsd = estimateCostUsd(tier, result.tokensIn, result.tokensOut)
  const webSources = research ? research.results.map((r) => ({ name: r.name || r.host, type: 'web', priority: 10 })) : []

  // persist (optional conversation id)
  let messageId: string | undefined
  if (input.conversationId) {
    const msg = await db.message.create({
      data: {
        conversationId: input.conversationId,
        role: 'ai',
        content: result.content,
        contextUsed: JSON.stringify({
          products: context.products.map((p) => p.name),
          policies: context.policies.map((p) => `${p.type}: ${p.title}`),
          rules: context.rules.map((r) => r.title),
          faqs: context.faqs.length,
          conflicts: context.conflicts.map((c) => c.topic),
        }),
        sourcesUsed: JSON.stringify([...context.sourcesUsed, ...webSources]),
        decision,
        status: 'sent',
      },
    })
    messageId = msg.id
    // update conversation handledBy if escalated
    if (decision === 'escalate') {
      await db.conversation.update({ where: { id: input.conversationId }, data: { status: 'escalated', handledBy: 'human', escalationReason: 'AI escalated based on guardrails/context.' } })
    }
  }

  // usage accounting
  await db.usageEvent.create({
    data: {
      workspaceId: input.workspaceId,
      type: input.conversationId ? 'live_message' : 'ai_request',
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      costUsd,
      model: result.model,
      meta: JSON.stringify({ agentId: agent.id, decision, latencyMs }),
    },
  })

  // Request tracing — record full operational metadata for the System Control Center
  const requestId = generateRequestId()
  const rlOutcome: string = (outcome as string) === 'error' ? 'error' : decision === 'escalate' ? 'escalated' : decision === 'uncertain' ? 'uncertain' : decision === 'refuse' ? 'refused' : 'success'
  await db.requestLog.create({
    data: {
      requestId,
      workspaceId: input.workspaceId,
      agentId: agent.id,
      conversationId: input.conversationId ?? null,
      messageId: messageId ?? null,
      customerMessage: input.customerMessage,
      aiResponse: result.content,
      intent,
      contextCategories: JSON.stringify({
        products: context.products.length,
        policies: context.policies.length,
        rules: context.rules.length,
        faqs: context.faqs.length,
        conflicts: context.conflicts.length,
      }),
      sourcesUsed: JSON.stringify(context.sourcesUsed.map((s) => ({ name: s.name, type: s.type, priority: s.priority }))),
      rulesTriggered: JSON.stringify(context.rules.map((r) => r.title)),
      model: result.model,
      provider: config.provider,
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      costUsd,
      latencyMs,
      outcome: rlOutcome,
      errorMessage,
    },
  }).catch(() => {})

  return {
    content: result.content,
    decision,
    context,
    sourcesUsed: context.sourcesUsed,
    tokensIn: result.tokensIn,
    tokensOut: result.tokensOut,
    model: result.model,
    messageId,
  }
}

// Streaming variant: yields content chunks, then a final event with metadata.
export async function* runAgentStream(input: AgentRunInput): AsyncGenerator<{ type: 'chunk' | 'done' | 'meta'; content?: string; meta?: Partial<AgentRunResult> }> {
  const agent = await db.agent.findFirst({ where: { id: input.agentId, workspaceId: input.workspaceId } })
  if (!agent) throw new Error('AGENT_NOT_FOUND')

  const tier = (agent.qualityTier as QualityTier) || 'balanced'
  const config: ModelConfig = {
    provider: agent.modelProvider || 'zai-gw',
    model: agent.modelName || 'glm-4-plus',
    fallback: agent.fallbackModel || undefined,
    temperature: agent.temperature ?? 0.4,
    outputLimit: agent.outputLimit ?? 800,
  }

  const context = await assembleContext(input.workspaceId, input.customerMessage)
  const research = await researchForMessage(agent, context, input.customerMessage).catch(() => null)
  const systemPrompt = buildAgentSystemPrompt(agent, context) + (research ? webResearchPromptBlock(research) : '')
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...(input.history ?? []).map((h) => ({ role: h.role, content: h.content } as ChatMessage)),
    { role: 'user', content: input.customerMessage },
  ]

  let full = ''
  for await (const chunk of generateStream({ messages, temperature: config.temperature, maxTokens: config.outputLimit }, config)) {
    full += chunk
    yield { type: 'chunk', content: chunk }
  }

  const decision = classifyDecision(full, context)
  const tokensIn = Math.ceil(messages.map((m) => m.content).join('\n').length / 4)
  const tokensOut = Math.ceil(full.length / 4)
  const webSources = research ? research.results.map((r) => ({ name: r.name || r.host, type: 'web', priority: 10 })) : []

  let messageId: string | undefined
  if (input.conversationId) {
    const msg = await db.message.create({
      data: {
        conversationId: input.conversationId,
        role: 'ai',
        content: full,
        contextUsed: JSON.stringify({
          products: context.products.map((p) => p.name),
          policies: context.policies.map((p) => `${p.type}: ${p.title}`),
          rules: context.rules.map((r) => r.title),
          faqs: context.faqs.length,
          conflicts: context.conflicts.map((c) => c.topic),
        }),
        sourcesUsed: JSON.stringify([...context.sourcesUsed, ...webSources]),
        decision,
        status: 'sent',
      },
    })
    messageId = msg.id
    if (decision === 'escalate') {
      await db.conversation.update({ where: { id: input.conversationId }, data: { status: 'escalated', handledBy: 'human', escalationReason: 'AI escalated based on guardrails/context.' } })
    }
  }

  await db.usageEvent.create({
    data: {
      workspaceId: input.workspaceId,
      type: input.conversationId ? 'live_message' : 'ai_request',
      tokensIn, tokensOut,
      costUsd: estimateCostUsd(tier, tokensIn, tokensOut),
      model: config.model,
      meta: JSON.stringify({ agentId: agent.id, decision, stream: true }),
    },
  })

  yield {
    type: 'done',
    meta: {
      content: full, decision, context, sourcesUsed: context.sourcesUsed,
      tokensIn, tokensOut, model: config.model, messageId,
    },
  }
}

// Suppress unused import warning for modelConfigForTier (kept for external use)
export { modelConfigForTier }

// Generate a short human-readable request ID like "8F42A"
function generateRequestId(): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  let id = ''
  for (let i = 0; i < 5; i++) id += chars[Math.floor(Math.random() * chars.length)]
  return id
}
