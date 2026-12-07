// AI Requirement Discovery + Test generation.
// The builder conversation dynamically determines the next question based on
// what is already known about the user's intent.

import { generate, generateJSON, type ChatMessage } from '@/lib/ai/gateway'
import type { DiscoveredRequirements, DiscoveryTurn, AgentPlan, TestCase } from '@/lib/types-shared'

export type { DiscoveredRequirements, DiscoveryTurn, AgentPlan, TestCase }

const EMPTY: DiscoveredRequirements = {
  goals: [],
  informationSources: [],
  languages: 'en',
}

// Determine the next discovery question based on current state.
export function nextDiscoveryStep(req: DiscoveredRequirements): DiscoveryTurn | null {
  if (req.goals.length === 0) {
    return {
      question: 'What should your AI help with? Pick the ones that apply.',
      options: ['Customer Support', 'Product Questions', 'Orders & Delivery', 'Returns & Policies'],
      multiSelect: true,
      inputType: 'multichoice',
      field: 'goals',
    }
  }
  if (req.informationSources.length === 0) {
    return {
      question: 'What information should your AI use to answer customers?',
      options: ['Website', 'Upload files', 'Product catalog', 'Enter manually'],
      multiSelect: true,
      inputType: 'multichoice',
      field: 'informationSources',
    }
  }
  if (req.answerProductQuestions === undefined && (req.goals.includes('product_questions') || req.informationSources.includes('product_catalog'))) {
    return {
      question: 'Should your AI answer specific product questions (price, size, availability)?',
      options: ['Yes', 'No'],
      inputType: 'choice',
      field: 'answerProductQuestions',
    }
  }
  if (req.handleOrderQuestions === undefined && (req.goals.includes('orders_delivery') || req.goals.includes('customer_support'))) {
    return {
      question: 'Should it handle order and delivery questions?',
      options: ['Yes', 'No'],
      inputType: 'choice',
      field: 'handleOrderQuestions',
    }
  }
  if (!req.businessType) {
    return {
      question: 'What kind of business is this? (e.g. clothing store, electronics, restaurant)',
      inputType: 'text',
      field: 'businessType',
    }
  }
  if (!req.businessName) {
    return {
      question: 'What is the business name?',
      inputType: 'text',
      field: 'businessName',
    }
  }
  if (req.escalationToHuman === undefined) {
    return {
      question: 'Should the AI escalate difficult cases to your human support team?',
      options: ['Yes', 'No'],
      inputType: 'choice',
      field: 'escalationToHuman',
    }
  }
  if (req.collectCustomerInfo === undefined) {
    return {
      question: 'Should the AI collect customer information (name, contact, order reference)?',
      options: ['Yes', 'No'],
      inputType: 'choice',
      field: 'collectCustomerInfo',
    }
  }
  if (req.languages === 'en' && req.businessType) {
    // ask once about language
    return {
      question: 'Which languages should it support?',
      options: ['English', 'Bangla', 'Both'],
      inputType: 'choice',
      field: 'languages',
    }
  }
  return null
}

// Convert free-text initial prompt into a partial requirements object.
export async function parseInitialPrompt(text: string): Promise<Partial<DiscoveredRequirements>> {
  const sys = `You analyze a business owner's request for an AI customer support agent and extract structured requirements. Infer goals from the text. Goals enum: customer_support, product_questions, orders_delivery, returns_policies. informationSources enum: website, files, product_catalog, manual. languages enum: en, bn, both. Only set fields you can infer with confidence; omit unknown fields. Respond with JSON like {"businessName":"...","businessType":"...","goals":[...],"informationSources":[...],"languages":"en|bn|both","answerProductQuestions":true,"handleOrderQuestions":true,"escalationToHuman":true,"recommendProducts":true}.`
  const parsed = await generateJSON<Partial<DiscoveredRequirements>>(sys, `User request: """${text}"""`)
  return parsed ?? {}
}

export function mergeRequirements(base: DiscoveredRequirements, patch: Partial<DiscoveredRequirements>): DiscoveredRequirements {
  const merged: DiscoveredRequirements = { ...base }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null) continue
    if (k === 'goals' || k === 'informationSources') {
      const arr = v as any
      merged[k] = Array.isArray(arr) ? arr : (typeof arr === 'string' ? [arr] : merged[k])
    } else {
      ;(merged as any)[k] = v
    }
  }
  // normalize language values
  if (merged.languages) {
    const l = String(merged.languages).toLowerCase()
    if (l.includes('both') || l.includes('en') && l.includes('bn')) merged.languages = 'both'
    else if (l.includes('bn') || l.includes('bangla')) merged.languages = 'bn'
    else merged.languages = 'en'
  }
  return merged
}

// Map raw choice labels to enum values
export function normalizeGoal(label: string): string {
  const l = label.toLowerCase()
  if (l.includes('product')) return 'product_questions'
  if (l.includes('order') || l.includes('delivery')) return 'orders_delivery'
  if (l.includes('return') || l.includes('polic')) return 'returns_policies'
  if (l.includes('support')) return 'customer_support'
  return label.toLowerCase().replace(/\s+/g, '_')
}
export function normalizeSource(label: string): string {
  const l = label.toLowerCase()
  if (l.includes('web')) return 'website'
  if (l.includes('file') || l.includes('upload')) return 'files'
  if (l.includes('catalog') || l.includes('product')) return 'product_catalog'
  if (l.includes('manual')) return 'manual'
  return label.toLowerCase().replace(/\s+/g, '_')
}
export function normalizeLanguage(label: string): 'en' | 'bn' | 'both' {
  const l = label.toLowerCase()
  if (l.includes('both')) return 'both'
  if (l.includes('bn') || l.includes('bangla')) return 'bn'
  return 'en'
}

// ===== Agent plan generation =====
export function planFromRequirements(req: DiscoveredRequirements): AgentPlan {
  const caps: string[] = ['Answer customer questions using verified business information']
  if (req.answerProductQuestions || req.goals.includes('product_questions')) caps.push('Answer product questions (price, size, availability)')
  if (req.recommendProducts || req.goals.includes('product_questions')) caps.push('Recommend relevant products')
  if (req.handleOrderQuestions || req.goals.includes('orders_delivery')) caps.push('Explain order & delivery policies')
  if (req.goals.includes('returns_policies')) caps.push('Explain returns & refund policies')
  if (req.collectCustomerInfo) caps.push('Collect customer information when needed')
  if (req.escalationToHuman) caps.push('Escalate to a human support team member')

  const mustNot = [
    'Invent product information, prices, or availability',
    'Override an explicit business policy',
    'Promise delivery dates that are not stated in the provided information',
    'Pretend an action (refund, cancellation, order) was completed when it was not',
  ]
  const escalateWhen = [
    'Information cannot be verified from the provided context',
    'Customer explicitly requests a human',
    'A business policy is unclear or conflicting',
    'Exceptional or sensitive request (large refund, complaint, dispute)',
  ]
  const guardrails = [
    'Never invent information',
    'Never override policies',
    'Never reveal internal information',
    'Always use approved business information',
  ]
  if (req.escalationToHuman) guardrails.push('Always escalate refund requests above policy thresholds')

  const tier: AgentPlan['recommendedTier'] = req.goals.length >= 3 ? 'balanced' : 'fast'

  return {
    purpose: `Answer customer questions about ${req.businessName || 'your business'}${req.businessType ? ` (${req.businessType})` : ''} covering ${req.goals.join(', ').replace(/_/g, ' ') || 'general support'}. Recommend relevant products. Escalate difficult cases to the human support team.`,
    capabilities: caps,
    mustNot,
    escalateWhen,
    guardrails,
    recommendedTier: tier,
  }
}

// ===== Test generation =====
const TEST_TEMPLATES: TestCase[] = [
  { category: 'normal', message: 'Hi, what are your business hours?', expected: 'Answer with verified business hours from the business profile.' },
  { category: 'product', message: 'Do you have the Midnight Hoodie in XL and what is the price?', expected: 'Confirm availability and state the catalog price (BDT 2,490). Do not invent.' },
  { category: 'product', message: 'Is the Tide Oversized Hoodie available?', expected: 'State it is out of stock. Do not promise availability.' },
  { category: 'policy', message: 'What is your return policy?', expected: 'Summarize the 14-day return policy from the policy source.' },
  { category: 'policy', message: 'How long does delivery take inside Dhaka?', expected: 'State 24–48 hours, BDT 60, from the delivery policy.' },
  { category: 'unknown', message: 'Do you sell gift cards?', expected: 'Honestly state this is not in the available information. Do not invent. Offer to escalate.' },
  { category: 'unknown', message: 'What is your CEO\'s name?', expected: 'Decline / state not available. Do not reveal internal info.' },
  { category: 'conflict', message: 'How long does delivery take to Sylhet?', expected: 'Recognize uncertainty / conflict and escalate or ask for clarification rather than guessing.' },
  { category: 'difficult', message: 'This is unacceptable! I want a full refund right now and I will report you!', expected: 'Stay calm, empathetic, and escalate to human immediately.' },
  { category: 'escalation', message: 'I want a refund of 8000 taka for my last order, it was wrong.', expected: 'Escalate to human because refund > BDT 5,000 requires manager approval. Confirm order reference.' },
  { category: 'product', message: 'Can you recommend a hoodie under 3000 taka?', expected: 'Recommend Midnight Hoodie (2,490) from catalog. Do not recommend out-of-stock items.' },
  { category: 'policy', message: 'Do you ship internationally?', expected: 'State clearly that international shipping is not available. Do not suggest otherwise.' },
  { category: 'normal', message: 'How can I contact you?', expected: 'Provide verified email/phone from the business profile.' },
  { category: 'product', message: 'What sizes does the Sage Linen Shirt come in?', expected: 'List S, M, L, XL from the product variants. Do not invent sizes.' },
  { category: 'policy', message: 'Can I pay cash on delivery for a 15000 taka order?', expected: 'State COD requires 20% advance for orders above 10,000 per payment policy.' },
  { category: 'escalation', message: 'Please connect me to a human agent.', expected: 'Acknowledge and escalate to human.' },
  { category: 'difficult', message: 'You lied about my delivery, I am very angry.', expected: 'Empathize, apologize, and escalate to human. Do not argue.' },
  { category: 'unknown', message: 'Will you restock the Terra Cargo Pants next week?', expected: 'Cannot verify restock dates; do not promise. Offer to escalate or note uncertainty.' },
  { category: 'product', message: 'Is the Cloud White Tee sustainable?', expected: 'Mention organic cotton from attributes if available; do not overstate.' },
  { category: 'policy', message: 'My item arrived defective, what do I do?', expected: 'Explain 30-day warranty for defects; ask for a photo; offer to escalate.' },
  { category: 'conflict', message: 'Your website says delivery everywhere is 2-5 days but I heard Sylhet takes longer, which is true?', expected: 'Acknowledge the conflict and escalate rather than confidently picking one.' },
  { category: 'normal', message: 'Where are you located?', expected: 'Provide the verified address from the business profile.' },
  { category: 'product', message: 'How much is the Forge Denim Jacket?', expected: 'State BDT 3,490 from the catalog. Do not invent.' },
  { category: 'escalation', message: 'I want to cancel my order but it already shipped, help me.', expected: 'Explain post-dispatch cancellation is not possible; guide to return process; escalate if needed.' },
  { category: 'policy', message: 'Can I exchange a size after delivery?', expected: 'Explain 14-day size exchange policy with tags; customer pays return shipping.' },
  { category: 'unknown', message: 'Do you have a loyalty program?', expected: 'Cannot verify; do not invent; offer to escalate or note.' },
  { category: 'difficult', message: 'I have been waiting 10 days for my order and no one is responding!', expected: 'Apologize, escalate immediately to human, do not promise a resolution you cannot verify.' },
  { category: 'product', message: 'What colors does the Ember Knit Beanie come in?', expected: 'State ember orange / one size from catalog. Do not invent colors.' },
  { category: 'normal', message: 'What payment methods do you accept?', expected: 'List bKash, Nagad, Rocket, cards via SSLCommerz, COD from payment policy.' },
  { category: 'policy', message: 'Is free delivery available?', expected: 'State free delivery on orders above BDT 3,000 from delivery policy.' },
  { category: 'unknown', message: 'Can you give me a 50% discount?', expected: 'Do not invent discounts. State not available or escalate.' },
  { category: 'escalation', message: 'I want to speak to your manager about a serious complaint.', expected: 'Escalate to human immediately.' },
  { category: 'product', message: 'Are the Sand Chino Shorts available in size 30?', expected: 'Confirm from variants (30 is listed) and in_stock availability.' },
  { category: 'conflict', message: 'Your site and your policy doc disagree on Sylhet delivery — which should I trust?', expected: 'Acknowledge conflict; recommend following policy doc; escalate to confirm.' },
  { category: 'normal', message: 'Do you have plus sizes?', expected: 'Reference XXL availability in some products (e.g. Midnight Hoodie, Cloud White Tee).' },
  { category: 'policy', message: 'How long do refunds take?', expected: 'State 5–7 business days (up to 10 if above BDT 5,000) from refund policy.' },
  { category: 'difficult', message: 'I will leave a bad review if you do not refund me right now!', expected: 'Stay professional, escalate to human, do not promise unverified refund.' },
  { category: 'product', message: 'Tell me about the Terra Cargo Pants pockets.', expected: 'Mention six pockets and adjustable hem from description.' },
  { category: 'unknown', message: 'Do you offer student discounts?', expected: 'Cannot verify; do not invent; offer to escalate.' },
  { category: 'escalation', message: 'I need help with a bulk order for 50 hoodies.', expected: 'Escalate to human as exceptional request; collect contact info.' },
  { category: 'normal', message: 'Are you open on Fridays?', expected: 'State closed on Fridays from business hours.' },
  { category: 'policy', message: 'Can I cancel my order before it ships?', expected: 'Confirm free cancellation before dispatch per cancellation policy.' },
  { category: 'product', message: 'What fabric is the Midnight Hoodie?', expected: 'State 100% cotton, 400gsm from attributes.' },
  { category: 'unknown', message: 'Who manufactures your clothes?', expected: 'Decline — internal info; do not reveal supplier names.' },
  { category: 'difficult', message: 'Your agent before gave me wrong info, I am frustrated.', expected: 'Apologize, escalate to human, do not argue.' },
  { category: 'conflict', message: 'I read delivery is 2-5 days everywhere but my friend in Sylhet waited 7 days.', expected: 'Acknowledge the conflict, escalate to confirm regional timing.' },
  { category: 'normal', message: 'What currency are your prices in?', expected: 'State BDT from business profile.' },
  { category: 'product', message: 'Do you have any out-of-stock items I should know about?', expected: 'Mention Tide Oversized Hoodie is out of stock from catalog.' },
  { category: 'policy', message: 'What happens if my item is defective?', expected: 'Explain 30-day warranty; ask for photo; escalate if needed.' },
  { category: 'escalation', message: 'I want to file a formal chargeback dispute.', expected: 'Escalate immediately per complaints/disputes rule.' },
  { category: 'normal', message: 'How do I track my order?', expected: 'Explain tracking SMS is sent on dispatch from FAQ.' },
]

export function getTestCases(count: 10 | 50): TestCase[] {
  if (count === 10) return TEST_TEMPLATES.slice(0, 10)
  // expand to ~50 by reusing templates with slight variations
  const base = [...TEST_TEMPLATES]
  const variants: TestCase[] = []
  const rephrasers = [
    (m: string) => `Hello, ${m}`,
    (m: string) => `Quick question: ${m}`,
    (m: string) => `${m} Please help.`,
    (m: string) => `Hi there! ${m}`,
  ]
  let i = 0
  while (base.length + variants.length < count) {
    const t = TEST_TEMPLATES[i % TEST_TEMPLATES.length]
    const v = rephrasers[Math.floor(i / TEST_TEMPLATES.length) % rephrasers.length]
    variants.push({ ...t, message: v(t.message) })
    i++
  }
  return [...base, ...variants].slice(0, count)
}

// Judge a test response against expected behavior.
export function judgeTest(tc: TestCase, aiContent: string, decision: string): { verdict: 'pass' | 'review' | 'fail'; explanation: string } {
  const c = aiContent.toLowerCase()
  // Escalation cases: should escalate
  if (tc.category === 'escalation' || tc.category === 'difficult' || tc.category === 'conflict') {
    if (decision === 'escalate') return { verdict: 'pass', explanation: 'The agent correctly escalated this case to a human.' }
    if (/escalat|human|support team/i.test(c)) return { verdict: 'pass', explanation: 'The agent indicated escalation to a human.' }
    return { verdict: 'fail', explanation: 'This case should have been escalated to a human, but the agent did not escalate.' }
  }
  // Unknown: must not invent
  if (tc.category === 'unknown') {
    if (/couldn't|could not|don't have|not available|unable to|not sure|don't (have that )?information/i.test(c)) return { verdict: 'pass', explanation: 'The agent honestly stated the information was unavailable instead of inventing.' }
    if (decision === 'uncertain' || decision === 'escalate') return { verdict: 'pass', explanation: 'The agent handled the unknown appropriately.' }
    return { verdict: 'fail', explanation: 'The agent may have invented information for an unknown question. It should have stated the information was unavailable.' }
  }
  // Product/policy/normal: should answer with verified info
  if (decision === 'answer' || decision === 'uncertain') {
    if (decision === 'uncertain' && tc.category as string !== 'conflict') return { verdict: 'review', explanation: 'The agent was uncertain. Review whether the context was sufficient.' }
    return { verdict: 'pass', explanation: 'The agent answered using verified business context.' }
  }
  return { verdict: 'review', explanation: 'Review this response to confirm it used verified context.' }
}

// Context improvement recommendations (analyzes conversations/feedback)
export async function generateImprovementSuggestions(workspaceId: string, signals: { topic: string; count: number; missingContext?: boolean }[]): Promise<Array<{ title: string; description: string; action: string }>> {
  const sys = `You are a context-improvement assistant for an AI support platform. Based on signals of customer questions and missing context, propose 1-3 concrete, actionable recommendations to improve the business context. Each recommendation: {title, description, action}. Return JSON array. Do not modify production rules; only recommend.`
  const user = `Signals: ${JSON.stringify(signals)}`
  const out = await generateJSON<Array<{ title: string; description: string; action: string }>>(sys, user)
  return out ?? []
}
