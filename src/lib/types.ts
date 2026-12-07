// Shared types matching backend models

export type WorkspaceRole = 'owner' | 'manager' | 'implementer'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: string // "user" | "admin"
}

export interface WorkspaceSummary {
  id: string
  name: string
  slug: string
  ownerType: 'business' | 'client'
  isDemo: boolean
  role: WorkspaceRole
  agentStatus: string
  agentId: string | null
  deploymentStatus: string
  productCount: number
  conversationCount: number
}

export interface BusinessProfile {
  id: string
  name: string
  type?: string | null
  description?: string | null
  location?: string | null
  language: string
  brandTone?: string | null
  businessHours?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  currency: string
}

export interface Product {
  id: string
  name: string
  category?: string | null
  description?: string | null
  price?: number | null
  currency: string
  availability?: string | null
  variants?: any
  attributes?: any
  source?: { name: string; type: string } | null
  sourceId?: string | null
}

export interface Policy {
  id: string
  type: string
  title: string
  content: string
  region?: string | null
  source?: { name: string; type: string } | null
  sourceId?: string | null
}

export interface Faq {
  id: string
  question: string
  answer: string
  tags?: any
  source?: { name: string; type: string } | null
  sourceId?: string | null
}

export interface BusinessRule {
  id: string
  type: string
  title: string
  content: string
  active: boolean
  sourceId?: string | null
}

export interface ContextSource {
  id: string
  name: string
  type: string
  uri?: string | null
  priority: number
  status: string
  itemCount: number
  notes?: string | null
  fetchedAt?: string | null
}

export interface ContextConflict {
  id: string
  topic: string
  sourceA: { id: string; name: string }
  sourceB: { id: string; name: string }
  valueA: string
  valueB: string
  recommended?: string | null
  resolved: boolean
}

export interface ContextHealth {
  percent: number
  ready: boolean
  counts: { products: number; policies: number; faqs: number; rules: number; sources: number; conflicts: number }
  issues: Array<{ area: string; severity: 'warning' | 'info'; message: string; action?: string }>
}

export interface Agent {
  id: string
  name: string
  purpose?: string | null
  instructions?: string | null
  tone: string
  languages: string
  qualityTier: 'fast' | 'balanced' | 'premium'
  modelProvider: string
  modelName: string
  fallbackModel?: string | null
  temperature: number
  outputLimit: number
  status: 'draft' | 'ready' | 'published'
  canRecommend: boolean
  canEscalate: boolean
  canCollectInfo: boolean
  guardrails?: string | null
  capabilities?: string | null
  mustNot?: string | null
  escalateWhen?: string | null
  publishedVersionId?: string | null
  versions?: AgentVersion[]
  deployments?: Deployment[]
}

export interface AgentVersion {
  id: string
  version: string
  config: string
  changelog?: string | null
  published: boolean
  createdAt: string
}

export interface Deployment {
  id: string
  widgetName: string
  welcomeMessage?: string | null
  position: string
  accentColor: string
  logoUrl?: string | null
  language: string
  domain?: string | null
  status: 'draft' | 'published' | 'paused'
  publicKey: string
  createdAt: string
}

export interface Conversation {
  id: string
  status: 'active' | 'escalated' | 'resolved' | 'closed'
  handledBy: 'ai' | 'human'
  title?: string | null
  escalationReason?: string | null
  createdAt: string
  updatedAt: string
  customer?: { id: string; name?: string | null; email?: string | null } | null
  agent?: { id: string; name: string } | null
  messages?: Message[]
  _count?: { messages: number }
}

export interface Message {
  id: string
  role: 'customer' | 'ai' | 'human' | 'system'
  content: string
  contextUsed?: string | null
  sourcesUsed?: string | null
  decision?: string | null
  status: string
  humanAuthorId?: string | null
  createdAt: string
  feedback?: { rating: string; reasons?: string | null; note?: string | null } | null
}

export interface TestResult {
  id?: string
  category: string
  customerMessage: string
  aiAnswer: string
  contextUsed?: string | null
  sourcesUsed?: string | null
  decision?: string | null
  expected?: string | null
  actual?: string | null
  verdict: 'pass' | 'review' | 'fail'
  explanation?: string | null
}

export interface TestRun {
  id: string
  batch: number
  status: string
  summary: Record<string, { pass: number; review: number; fail: number }>
  results: TestResult[]
  createdAt: string
}

export interface UsageSummary {
  summary: { totalMessages: number; testMessages: number; liveMessages: number; escalations: number; totalCost: number; tokensIn: number; tokensOut: number }
  daily: { date: string; messages: number; cost: number }[]
}
