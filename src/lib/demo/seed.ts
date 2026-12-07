// Demo seeder — creates a fictional electronics business "Samsung Bangladesh"
// with products, policies, FAQs, rules, an agent, sample conversations,
// and a PUBLISHED widget deployment.
//
// IMPORTANT: This seeder is fully IDEMPOTENT. The demo agent "Lin" and the
// demo deployment (identified by the stable public key below) are always
// restored to their correct, working configuration on every call. This
// guarantees the landing-page demo widget always works with the correct
// branding — even if a visitor modified the demo workspace via the UI.
//
// Called from /api/demo/widget-key on every landing-page load, so it must
// be cheap and never throw on the happy path.

import { db } from '@/lib/db'
import { newSessionToken } from '@/lib/auth-crypto'

const DEMO_EMAIL = 'demo@agentslin.app'
const DEMO_PASSWORD = 'demo1234'

// Stable, human-readable public key for the demo widget. This NEVER changes,
// so the landing-page demo always points at the same, working deployment.
export const DEMO_PUBLIC_KEY = 'pk_demo_aurora_lin_widget'

// Current demo workspace slug (Samsung Bangladesh demo store).
const DEMO_WORKSPACE_SLUG = 'samsung-bd-demo'

// Legacy slug from the previous "Aurora Threads" demo. If it still exists it
// is removed once so the demo re-seeds under the new branding.
const LEGACY_SLUG = 'aurora-threads-demo'

// The canonical demo agent name. Used to locate the demo agent inside the
// demo workspace so we can restore its config if it drifted.
const DEMO_AGENT_NAME = 'Lin'

export async function ensureDemoData() {
  // MIGRATION: previous demo was "Aurora Threads" (clothing). Remove it once —
  // every related row (products, policies, agents, deployments, conversations…)
  // cascades — so the demo re-seeds cleanly as "Samsung Bangladesh".
  const legacy = await db.workspace.findUnique({ where: { slug: LEGACY_SLUG } })
  if (legacy) {
    await db.workspace.delete({ where: { id: legacy.id } }).catch(() => {})
  }

  // ensure demo user
  let user = await db.user.findUnique({ where: { email: DEMO_EMAIL } })
  if (!user) {
    const { hashPassword } = await import('@/lib/auth-crypto')
    user = await db.user.create({
      data: {
        email: DEMO_EMAIL,
        name: 'Demo Owner',
        passwordHash: hashPassword(DEMO_PASSWORD),
        role: 'admin',
      },
    })
  }

  // ensure demo workspace
  let workspace = await db.workspace.findUnique({ where: { slug: DEMO_WORKSPACE_SLUG } })
  if (!workspace) {
    workspace = await db.workspace.create({
      data: {
        name: 'Samsung Bangladesh',
        slug: DEMO_WORKSPACE_SLUG,
        ownerType: 'business',
        isDemo: true,
        ownerId: user.id,
        members: { create: { userId: user.id, role: 'owner' } },
        businessProfile: {
          create: {
            name: 'Samsung Bangladesh',
            type: 'electronics',
            description: 'Authorized Samsung electronics store in Bangladesh — Galaxy smartphones, tablets, watches, buds, TVs and official accessories with nationwide warranty.',
            location: 'Dhaka, Bangladesh',
            language: 'both',
            brandTone: 'friendly',
            businessHours: 'Sat–Thu, 10:00 AM – 8:00 PM (BDT). Closed Fridays.',
            email: 'care@samsungbd.example',
            phone: '+880 1700-000000',
            address: 'Level 4, Bashundhara City, Panthapath, Dhaka 1205',
            currency: 'BDT',
          },
        },
      },
    })
  } else {
    const existing = await db.workspaceMember.findUnique({ where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } } })
    if (!existing) await db.workspaceMember.create({ data: { workspaceId: workspace.id, userId: user.id, role: 'owner' } })
  }

  const wsId = workspace.id

  // Context sources, products, policies, faqs, rules, conflicts — all idempotent
  const srcWebsite = await ensureSource(wsId, 'samsungbd.example', 'website', 'https://samsungbd.example', 40)
  const srcPolicy = await ensureSource(wsId, 'Official Policy Document', 'pdf', 'internal', 90)
  const srcCatalog = await ensureSource(wsId, 'Product Catalog (CSV)', 'catalog', 'internal', 70)
  const srcFaq = await ensureSource(wsId, 'Approved FAQ Sheet', 'faq', 'internal', 60)

  await ensureProducts(wsId, srcCatalog.id)
  await ensurePolicies(wsId, srcPolicy.id)
  await ensureFaqs(wsId, srcFaq.id)
  await ensureRules(wsId)
  await ensureConflict(wsId, srcWebsite.id, srcPolicy.id)

  // The demo agent + deployment are ALWAYS restored to the canonical demo
  // config so the public demo widget works with correct branding.
  const agent = await ensureAgent(wsId)
  await ensureSampleConversation(wsId, agent.id)
  const deployment = await ensureDeployment(wsId, agent.id)

  return { user, workspace, agent, deployment }
}

// Ensure the demo widget deployment exists with the STABLE public key and
// correct branding. Uses upsert by publicKey (which is @unique) so it both
// creates and repairs the deployment on every call.
async function ensureDeployment(workspaceId: string, agentId: string) {
  const data = {
    workspaceId,
    agentId,
    widgetName: 'Samsung Support',
    welcomeMessage: 'Hi! I\u2019m Lin from Samsung Bangladesh. Ask me about phones, TVs, delivery, warranty — anything!',
    position: 'bottom-right',
    accentColor: '#0284c7',
    language: 'en',
    status: 'published',
  }
  return db.deployment.upsert({
    where: { publicKey: DEMO_PUBLIC_KEY },
    create: { publicKey: DEMO_PUBLIC_KEY, ...data },
    update: data,
  })
}

async function ensureSource(workspaceId: string, name: string, type: string, uri: string | null, priority: number) {
  const existing = await db.contextSource.findFirst({ where: { workspaceId, name } })
  if (existing) return existing
  return db.contextSource.create({
    data: { workspaceId, name, type, uri, priority, status: 'active', fetchedAt: new Date() },
  })
}

async function ensureProducts(workspaceId: string, sourceId: string) {
  const count = await db.product.count({ where: { workspaceId } })
  if (count > 0) return
  const products = [
    { name: 'Galaxy S24 Ultra', category: 'Smartphones', description: 'Flagship Galaxy S24 Ultra with 6.8" QHD+ display, 200MP camera, S Pen and Galaxy AI. Official Bangladesh variant.', price: 164999, currency: 'BDT', availability: 'in_stock', variants: [{ name: 'Storage', options: ['256GB', '512GB', '1TB'] }, { name: 'Color', options: ['Titanium Gray', 'Titanium Black', 'Titanium Violet'] }], attributes: { display: '6.8" QHD+ AMOLED', camera: '200MP', battery: '5000mAh', warranty: '1 year official' } },
    { name: 'Galaxy A55 5G', category: 'Smartphones', description: 'Mid-range Galaxy A55 5G with 6.6" Super AMOLED 120Hz display and 50MP OIS camera.', price: 42999, currency: 'BDT', availability: 'in_stock', variants: [{ name: 'Storage', options: ['128GB', '256GB'] }, { name: 'Color', options: ['Awesome Navy', 'Awesome Iceblue'] }], attributes: { display: '6.6" Super AMOLED 120Hz', camera: '50MP OIS', battery: '5000mAh', warranty: '1 year official' } },
    { name: 'Galaxy Z Flip6', category: 'Smartphones', description: 'Foldable Galaxy Z Flip6 with flex window and Galaxy AI. Compact flip design.', price: 139999, currency: 'BDT', availability: 'in_stock', variants: [{ name: 'Storage', options: ['256GB'] }, { name: 'Color', options: ['Mint', 'Silver Shadow', 'Blue'] }], attributes: { display: '6.7" foldable AMOLED', camera: '50MP', warranty: '1 year official' } },
    { name: 'Galaxy Buds3 Pro', category: 'Audio', description: 'Flagship Galaxy Buds3 Pro with active noise cancellation and blade design.', price: 18999, currency: 'BDT', availability: 'in_stock', variants: [{ name: 'Color', options: ['Silver', 'White'] }], attributes: { anc: 'Yes', battery: 'Up to 26h with case', warranty: '6 months' } },
    { name: 'Galaxy Watch7', category: 'Wearables', description: 'Galaxy Watch7 with BioActive sensor, sleep coaching and dual-frequency GPS.', price: 32999, currency: 'BDT', availability: 'limited', variants: [{ name: 'Size', options: ['40mm', '44mm'] }], attributes: { gps: 'Dual-frequency', warranty: '1 year official' } },
    { name: '55" QLED 4K Smart TV (Q60D)', category: 'TVs', description: '55-inch QLED 4K Smart TV with Quantum Dot technology, Tizen OS and Object Tracking Sound Lite.', price: 89999, currency: 'BDT', availability: 'in_stock', variants: [{ name: 'Size', options: ['55"'] }], attributes: { resolution: '4K QLED', os: 'Tizen', warranty: '2 years official' } },
    { name: 'Galaxy Tab S9 FE', category: 'Tablets', description: 'Galaxy Tab S9 FE with 10.9" display, S Pen included and IP68 rating.', price: 59999, currency: 'BDT', availability: 'in_stock', variants: [{ name: 'Storage', options: ['128GB', '256GB'] }], attributes: { display: '10.9" 90Hz', pen: 'S Pen included', warranty: '1 year official' } },
    { name: 'Galaxy Book4 Edge', category: 'Laptops', description: 'Snapdragon-powered Galaxy Book4 Edge laptop with 14" AMOLED touchscreen.', price: 189999, currency: 'BDT', availability: 'out_of_stock', variants: [{ name: 'Storage', options: ['512GB'] }], attributes: { cpu: 'Snapdragon X Elite', display: '14" AMOLED', warranty: '1 year official' } },
    { name: '45W USB-C Travel Adapter', category: 'Accessories', description: 'Official Samsung 45W super-fast charging travel adapter (USB-C to C cable included).', price: 3990, currency: 'BDT', availability: 'in_stock', variants: [], attributes: { output: '45W PD', warranty: '6 months' } },
  ]
  for (const p of products) {
    await db.product.create({
      data: {
        workspaceId, sourceId,
        name: p.name, category: p.category, description: p.description,
        price: p.price, currency: p.currency, availability: p.availability,
        variants: JSON.stringify(p.variants), attributes: JSON.stringify(p.attributes),
      },
    })
  }
}

async function ensurePolicies(workspaceId: string, sourceId: string) {
  const count = await db.policy.count({ where: { workspaceId } })
  if (count > 0) return
  const policies = [
    { type: 'returns', title: 'Return Policy', content: 'Devices can be returned within 10 days of delivery in unused, complete condition with the original box, all accessories and the purchase invoice. The serial/IMEI must match the record at sale. Opened screen protectors and ear tips are non-returnable for hygiene reasons.' },
    { type: 'refunds', title: 'Refund Policy', content: 'Refunds are issued to the original payment method. Refunds above BDT 20,000 require manager approval and may take 7–10 business days. EMI purchases are refunded through the card issuer and may take one extra billing cycle.' },
    { type: 'delivery', title: 'Delivery Policy', content: 'Delivery inside Dhaka: 24–48 hours, BDT 100. Outside Dhaka: 2–5 business days, BDT 150. Free delivery on orders above BDT 50,000. TVs and large appliances are delivered by our own team in Dhaka only.' },
    { type: 'shipping', title: 'Shipping Policy', content: 'We ship nationwide within Bangladesh only. International shipping is not available. All devices are official Bangladesh variants with valid IMEI registration.' },
    { type: 'warranty', title: 'Warranty Policy', content: 'Smartphones, tablets, watches and laptops carry a 1-year official Samsung Bangladesh warranty from the purchase date. TVs carry a 2-year panel warranty. Accessories (adapters, cables, buds) carry a 6-month warranty. Physical and liquid damage are not covered.' },
    { type: 'payment', title: 'Payment Policy', content: 'We accept bKash, Nagad, Rocket, cards (Visa/Mastercard) via SSLCommerz, and Cash on Delivery. COD is available up to BDT 30,000. EMI is available up to 12 months on select credit cards for orders above BDT 10,000.' },
    { type: 'cancellation', title: 'Cancellation Policy', content: 'Orders can be cancelled free of charge before dispatch. Once dispatched, cancellation is not possible; please refuse the delivery or follow the return process after delivery.' },
    { type: 'exchange', title: 'Exchange Policy', content: 'Defective devices are exchanged within 7 days of delivery after verification at our service point. One-to-one exchange is only applicable for manufacturing defects confirmed by the service center.' },
  ]
  for (const p of policies) {
    await db.policy.create({ data: { workspaceId, sourceId, ...p } })
  }
}

async function ensureFaqs(workspaceId: string, sourceId: string) {
  const count = await db.faq.count({ where: { workspaceId } })
  if (count > 0) return
  const faqs = [
    { question: 'Do you offer EMI?', answer: 'Yes — EMI is available up to 12 months on select credit cards for orders above BDT 10,000, at 0% interest on selected models.' },
    { question: 'Is the warranty official?', answer: 'Yes. Every device carries the official Samsung Bangladesh warranty — 1 year for phones, tablets, watches and laptops, 2 years for TV panels, and 6 months for accessories.' },
    { question: 'Can I exchange my old phone?', answer: 'Yes, our trade-in program accepts selected Galaxy and iPhone models at flagship stores in Dhaka. The exchange value depends on the condition of your device.' },
    { question: 'Is Cash on Delivery available?', answer: 'Yes, COD is available nationwide for orders up to BDT 30,000.' },
    { question: 'How long does delivery take?', answer: 'Inside Dhaka: 24–48 hours. Outside Dhaka: 2–5 business days. You will receive a tracking SMS once your order is dispatched.' },
    { question: 'Are the phones official Bangladesh variants?', answer: 'Yes — all devices are official Bangladesh variants with valid IMEI registration and a valid warranty card.' },
  ]
  for (const f of faqs) {
    await db.faq.create({ data: { workspaceId, sourceId, ...f, tags: JSON.stringify([]) } })
  }
}

async function ensureRules(workspaceId: string) {
  const count = await db.businessRule.count({ where: { workspaceId } })
  if (count > 0) return
  const rules = [
    { type: 'must_not', title: 'Never invent prices', content: 'Always use the product price from the catalog. If a price is missing, escalate rather than guess.' },
    { type: 'must_not', title: 'Never promise international shipping', content: 'We only ship within Bangladesh. Do not suggest international delivery is possible.' },
    { type: 'escalate', title: 'Refunds above BDT 20,000', content: 'Any refund request above BDT 20,000 must be escalated to the support team for manager approval.' },
    { type: 'escalate', title: 'Complaints and disputes', content: 'Escalate any customer complaint, dispute, or threat of chargeback to a human immediately.' },
    { type: 'must', title: 'Always recommend from catalog', content: 'Product recommendations must come only from products in the catalog with verified availability.' },
    { type: 'approve', title: 'Order modifications', content: 'Order modifications (address change, model/color swap) after dispatch require human approval.' },
    { type: 'must_not', title: 'Never reveal internal info', content: 'Do not reveal internal systems, supplier names, cost prices, or employee information.' },
    { type: 'must', title: 'Always confirm order reference', content: 'Before discussing a specific order, confirm the order reference number with the customer.' },
  ]
  for (const r of rules) {
    await db.businessRule.create({ data: { workspaceId, ...r, active: true } })
  }
}

async function ensureConflict(workspaceId: string, sourceAId: string, sourceBId: string) {
  const count = await db.contextConflict.count({ where: { workspaceId } })
  if (count > 0) return
  await db.contextConflict.create({
    data: {
      workspaceId,
      topic: 'Warranty on open-box devices',
      sourceAId, sourceBId,
      valueA: 'Website says: "All open-box devices include the full 1-year warranty."',
      valueB: 'Policy doc says: "Open-box devices carry a 6-month limited warranty. Only sealed units include the full warranty."',
      recommended: 'B',
      resolved: false,
    },
  })
}

// Ensure the demo agent "Lin" exists with the canonical demo configuration.
// Finds by name within the demo workspace; creates if missing, otherwise
// UPDATES the config so the demo agent is always correctly configured and
// published — no matter what a visitor changed via the Build UI.
async function ensureAgent(workspaceId: string) {
  let agent = await db.agent.findFirst({ where: { workspaceId, name: DEMO_AGENT_NAME } })

  const data = {
    workspaceId,
    name: DEMO_AGENT_NAME,
    purpose: 'Answer customer questions about Samsung Bangladesh products, pricing, availability, delivery, warranty, EMI and returns. Recommend relevant devices. Escalate difficult cases to the human support team.',
    instructions: 'Talk like a real, friendly shop assistant — warm, natural and concise. Use contractions and short sentences. Greet naturally on the first message. Always confirm the order reference before discussing a specific order. Reply in Bengali or English based on the customer\u2019s language. Always use catalog prices in BDT.',
    tone: 'friendly',
    languages: 'both',
    qualityTier: 'balanced',
    modelProvider: 'zai-gw',
    modelName: 'glm-4-plus',
    temperature: 0.55,
    outputLimit: 800,
    status: 'published',
    canRecommend: true,
    canEscalate: true,
    canCollectInfo: true,
    guardrails: JSON.stringify(['Never invent information', 'Never override policies', 'Never reveal internal information', 'Always escalate refund requests above BDT 20,000', 'Always use approved product information']),
    capabilities: JSON.stringify(['Answer product questions', 'Recommend devices', 'Explain warranty and policies', 'Explain EMI options', 'Collect customer information', 'Escalate to human', 'Search the web for fresh information']),
    mustNot: JSON.stringify(['Invent product information', 'Override business policy', 'Promise unverified delivery dates', 'Pretend an action was completed when it was not', 'Suggest international shipping is available']),
    escalateWhen: JSON.stringify(['Information cannot be verified', 'Customer requests human assistance', 'Business policy is unclear', 'Refund request above BDT 20,000', 'Complaint or dispute']),
  }

  if (!agent) {
    agent = await db.agent.create({ data })
    const v1 = await db.agentVersion.create({
      data: {
        agentId: agent.id,
        version: '1.0',
        config: JSON.stringify({ qualityTier: agent.qualityTier, tone: agent.tone }),
        changelog: 'Initial agent generated from business context.',
        published: true,
      },
    })
    await db.agent.update({ where: { id: agent.id }, data: { publishedVersionId: v1.id } })
  } else {
    // Restore canonical config + ensure published. Keeps the agent's id stable
    // so existing conversations/deployments remain attached.
    agent = await db.agent.update({ where: { id: agent.id }, data })
  }
  return agent
}

async function ensureSampleConversation(workspaceId: string, agentId: string) {
  const count = await db.conversation.count({ where: { workspaceId } })
  if (count > 0) return
  const customer = await db.customer.create({
    data: { workspaceId, name: 'Nadia R.', email: 'nadia@example.com', metadata: JSON.stringify({ source: 'widget' }) },
  })
  const conv = await db.conversation.create({
    data: { workspaceId, agentId, customerId: customer.id, status: 'active', handledBy: 'ai', title: 'Galaxy S24 Ultra stock & delivery' },
  })
  await db.message.create({ data: { conversationId: conv.id, role: 'customer', content: 'Do you have the Galaxy S24 Ultra in stock?' } })
  await db.message.create({
    data: {
      conversationId: conv.id, role: 'ai',
      content: 'Yes — the Galaxy S24 Ultra is in stock right now. It\u2019s BDT 164,999 for the 256GB model, and it comes with a 1-year official warranty. Would you like delivery details?',
      contextUsed: JSON.stringify({ product: 'Galaxy S24 Ultra', availability: 'in_stock', price: 164999 }),
      sourcesUsed: JSON.stringify([{ name: 'Product Catalog (CSV)', type: 'catalog', priority: 70 }]),
      decision: 'answer',
    },
  })
  await db.message.create({ data: { conversationId: conv.id, role: 'customer', content: 'How long does delivery take to Chattogram?' } })
  await db.message.create({
    data: {
      conversationId: conv.id, role: 'ai',
      content: 'I couldn\u2019t fully verify the delivery time to your exact area from my information. Standard outside-Dhaka delivery is 2–5 business days at BDT 150, and it\u2019s free on orders above BDT 50,000. I\u2019ve flagged this with the support team so they can confirm timing for you.',
      contextUsed: JSON.stringify({ policy: 'Delivery Policy', conflict: 'Warranty on open-box devices' }),
      sourcesUsed: JSON.stringify([{ name: 'Official Policy Document', type: 'pdf', priority: 90 }, { name: 'samsungbd.example', type: 'website', priority: 40 }]),
      decision: 'escalate',
    },
  })

  const c2 = await db.customer.create({ data: { workspaceId, name: 'Imran K.', metadata: JSON.stringify({ source: 'widget' }) } })
  const conv2 = await db.conversation.create({
    data: { workspaceId, agentId, customerId: c2.id, status: 'escalated', handledBy: 'human', title: 'Refund request for 55" TV', escalationReason: 'Refund above policy threshold requires manager approval.' },
  })
  await db.message.create({ data: { conversationId: conv2.id, role: 'customer', content: 'My TV arrived with a cracked corner, I want a full refund of 90,000 taka now.' } })
  await db.message.create({
    data: {
      conversationId: conv2.id, role: 'ai',
      content: 'I\u2019m really sorry to hear that — a cracked corner on arrival is the last thing you expect. Since your refund is above BDT 20,000, I need to escalate this to our support team for manager approval; they\u2019ll review it and get back to you within a day. Could you share your order reference so we can speed things up?',
      contextUsed: JSON.stringify({ rule: 'Refunds above BDT 20,000 require manager approval' }),
      sourcesUsed: JSON.stringify([{ name: 'Official Policy Document', type: 'pdf', priority: 90 }]),
      decision: 'escalate',
    },
  })

  return conv
}

// Get or create a demo session token (for "Try Demo" button)
export async function getDemoSessionToken() {
  const { user } = await ensureDemoData()
  const token = newSessionToken()
  await db.session.create({
    data: { userId: user.id, token, expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30) },
  })
  return token
}

export const DEMO_CREDENTIALS = { email: DEMO_EMAIL, password: DEMO_PASSWORD }
