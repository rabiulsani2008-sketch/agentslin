import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { generateJSON } from '@/lib/ai/gateway'
import { apiOk, apiError, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

// GET: analyze feedback + conversations and recommend context improvements.
// Does NOT auto-modify production rules — only recommends.
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))

  // Gather signals: negative feedback, escalation reasons, frequent topics in conversations
  const [feedbackMsgs, escalated, messages, products, policies, faqs, rules] = await Promise.all([
    db.message.findMany({
      where: { conversation: { workspaceId: ws.id }, feedback: { rating: 'needs_improvement' } },
      include: { feedback: true, conversation: true },
      take: 30,
    }),
    db.conversation.findMany({ where: { workspaceId: ws.id, status: 'escalated' }, take: 20 }),
    db.message.findMany({ where: { conversation: { workspaceId: ws.id }, role: 'customer' }, take: 100, orderBy: { createdAt: 'desc' } }),
    db.product.count({ where: { workspaceId: ws.id } }),
    db.policy.count({ where: { workspaceId: ws.id } }),
    db.faq.count({ where: { workspaceId: ws.id } }),
    db.businessRule.count({ where: { workspaceId: ws.id, active: true } }),
  ])

  // topic frequency from customer messages (simple keyword buckets)
  const topicBuckets: Record<string, number> = {}
  const topics = ['shipping', 'delivery', 'sylhet', 'return', 'refund', 'size', 'price', 'stock', 'payment', 'bkash', 'cod', 'warranty', 'exchange', 'cancel', 'discount']
  for (const m of messages) {
    const t = m.content.toLowerCase()
    for (const topic of topics) {
      if (t.includes(topic)) topicBuckets[topic] = (topicBuckets[topic] || 0) + 1
    }
  }
  const topTopics = Object.entries(topicBuckets).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ topic: k, count: v }))

  // reason frequency from feedback
  const reasonBuckets: Record<string, number> = {}
  for (const m of feedbackMsgs) {
    if (m.feedback?.reasons) {
      try {
        const arr = JSON.parse(m.feedback.reasons)
        if (Array.isArray(arr)) for (const r of arr) reasonBuckets[r] = (reasonBuckets[r] || 0) + 1
      } catch {}
    }
  }
  const topReasons = Object.entries(reasonBuckets).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ reason: k, count: v }))

  // detect "missing context" signals: topics asked about but not present in policies/faqs
  const policyTypes = new Set((await db.policy.findMany({ where: { workspaceId: ws.id }, select: { type: true } })).map((p) => p.type.toLowerCase()))
  const missingContext: Array<{ topic: string; count: number; missingContext: true }> = []
  for (const t of topTopics) {
    const hasPolicy = policyTypes.has(t.topic) || policyTypes.has(t.topic.replace('shipping', 'delivery'))
    const inFaqs = faqs > 0 // simplified
    if (!hasPolicy && t.count >= 2) missingContext.push({ topic: t.topic, count: t.count, missingContext: true })
  }

  // Ask AI for concrete recommendations
  const signals = {
    workspace: ws.name,
    negativeFeedbackCount: feedbackMsgs.length,
    topFeedbackReasons: topReasons,
    escalationCount: escalated.length,
    escalationReasons: escalated.map((e) => e.escalationReason).filter(Boolean).slice(0, 5),
    topCustomerTopics: topTopics,
    missingContextSignals: missingContext,
    currentContext: { products, policies, faqs, rules },
  }

  const sys = `You are a context-improvement assistant for an AI customer support platform. Based on signals from real conversations and feedback, propose 1-4 concrete, actionable recommendations to improve the business context. Each recommendation must be a JSON object:
{ "title": "...", "description": "what to do and why", "action": "short CTA label", "area": "products|policies|faqs|rules|sources", "severity": "info|warning" }
Base recommendations ONLY on the provided signals. Do not invent. Do not modify production rules — only recommend. Return a JSON array.`
  const user_prompt = `Signals: ${JSON.stringify(signals)}`
  let recommendations: Array<{ title: string; description: string; action: string; area: string; severity: string }> = []
  try {
    const out = await generateJSON<Array<any>>(sys, user_prompt)
    if (Array.isArray(out)) recommendations = out.slice(0, 5)
  } catch {
    // fallback: rule-based recommendations
    if (missingContext.length > 0) {
      for (const mc of missingContext.slice(0, 2)) {
        recommendations.push({
          title: `Add a ${mc.topic} policy`,
          description: `Customers asked about ${mc.topic} ${mc.count} times, but no specific policy covers it. Adding an authoritative ${mc.topic} policy will reduce uncertainty and escalations.`,
          action: `Add ${mc.topic} policy`,
          area: 'policies',
          severity: 'warning',
        })
      }
    }
    if (topReasons.length > 0) {
      recommendations.push({
        title: `Address "${topReasons[0].reason}" feedback`,
        description: `${topReasons[0].count} customer(s) marked AI responses as "${topReasons[0].reason}". Review the related context and tighten the agent instructions or add a guardrail.`,
        action: 'Review feedback',
        area: 'rules',
        severity: 'info',
      })
    }
    if (faqs < 3) {
      recommendations.push({ title: 'Add more FAQs', description: `You have ${faqs} FAQs. Adding common questions helps the AI answer faster and more consistently.`, action: 'Add FAQs', area: 'faqs', severity: 'info' })
    }
  }

  return apiOk({
    recommendations,
    signals: { negativeFeedback: feedbackMsgs.length, escalations: escalated.length, topTopics, topReasons, missingContext },
  })
}
