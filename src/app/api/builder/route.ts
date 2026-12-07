import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'
import { parseInitialPrompt, nextDiscoveryStep, normalizeGoal, normalizeSource, normalizeLanguage, planFromRequirements, mergeRequirements, type DiscoveredRequirements } from '@/lib/agent/builder'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// POST: parse an initial free-text prompt into partial requirements,
// then compute the next discovery question.
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const body = await getBody(req)
  const { text, current } = body as { text: string; current?: DiscoveredRequirements }

  const base: DiscoveredRequirements = mergeRequirements(
    { goals: [], informationSources: [], languages: 'en' },
    current ?? {},
  )

  const parsed = await parseInitialPrompt(text)
  // normalize parsed goals/sources/language
  if (Array.isArray((parsed as any).goals)) (parsed as any).goals = (parsed as any).goals.map((g: string) => normalizeGoal(g))
  if (Array.isArray((parsed as any).informationSources)) (parsed as any).informationSources = (parsed as any).informationSources.map((s: string) => normalizeSource(s))
  if ((parsed as any).languages) (parsed as any).languages = normalizeLanguage((parsed as any).languages)

  const merged = mergeRequirements(base, parsed)
  const next = nextDiscoveryStep(merged)
  const plan = next === null ? planFromRequirements(merged) : null

  return apiOk({ requirements: merged, parsed, next, plan })
}

// PUT: apply an answer (choice/text) to a field and compute the next step
export async function PUT(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const body = await getBody(req)
  const { current, field, value, multiSelect } = body as {
    current: DiscoveredRequirements
    field: keyof DiscoveredRequirements
    value: string | string[]
    multiSelect?: boolean
  }

  let patch: Partial<DiscoveredRequirements> = {}
  if (field === 'goals') {
    const arr = Array.isArray(value) ? value : [value]
    patch.goals = Array.from(new Set([...(current.goals || []), ...arr.map((v) => normalizeGoal(String(v)))]))
  } else if (field === 'informationSources') {
    const arr = Array.isArray(value) ? value : [value]
    patch.informationSources = Array.from(new Set([...(current.informationSources || []), ...arr.map((v) => normalizeSource(String(v)))]))
  } else if (field === 'languages') {
    patch.languages = normalizeLanguage(String(value))
  } else if (field === 'answerProductQuestions' || field === 'handleOrderQuestions' || field === 'escalationToHuman' || field === 'collectCustomerInfo' || field === 'recommendProducts') {
    (patch as any)[field] = String(value).toLowerCase().startsWith('y')
  } else {
    (patch as any)[field] = typeof value === 'string' ? value : value[0]
  }

  const merged = mergeRequirements(current, patch)
  const next = nextDiscoveryStep(merged)
  const plan = next === null ? planFromRequirements(merged) : null
  return apiOk({ requirements: merged, next, plan })
}
