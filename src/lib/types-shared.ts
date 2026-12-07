// Shared types with no runtime dependencies — safe to import from client and server.

export interface DiscoveredRequirements {
  businessName?: string
  businessType?: string
  goals: string[]
  informationSources: string[]
  answerProductQuestions?: boolean
  handleOrderQuestions?: boolean
  languages: string // "en" | "bn" | "both"
  escalationToHuman?: boolean
  collectCustomerInfo?: boolean
  recommendProducts?: boolean
  notes?: string
}

export interface AgentPlan {
  purpose: string
  capabilities: string[]
  mustNot: string[]
  escalateWhen: string[]
  guardrails: string[]
  recommendedTier: 'fast' | 'balanced' | 'premium'
}

export interface DiscoveryTurn {
  question: string
  options?: string[]
  multiSelect?: boolean
  field?: keyof DiscoveredRequirements
  inputType?: 'text' | 'choice' | 'multichoice' | 'none'
}

export interface TestCase {
  category: 'normal' | 'product' | 'policy' | 'unknown' | 'conflict' | 'difficult' | 'escalation'
  message: string
  expected: string
}
