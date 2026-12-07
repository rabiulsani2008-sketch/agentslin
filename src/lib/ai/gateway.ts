// AI Gateway — multi-provider with real, working AI.
// PRIMARY: z-ai-web-dev-sdk (server-side only, always available in this environment).
// OPTIONAL: OpenRouter (used only when OPENROUTER_API_KEY is configured).
// The frontend NEVER calls any AI provider directly — everything goes through here.

import ZAI from 'z-ai-web-dev-sdk'

export type QualityTier = 'fast' | 'balanced' | 'premium'

export interface ModelConfig {
  provider: string
  model: string
  fallback?: string
  temperature: number
  outputLimit: number
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface GenerateOptions {
  messages: ChatMessage[]
  temperature?: number
  maxTokens?: number
  thinking?: boolean
  stream?: boolean
}

export interface GenerateResult {
  content: string
  tokensIn: number
  tokensOut: number
  model: string
  provider?: string
}

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

// The built-in gateway model (served by z-ai SDK — GLM family)
const PRIMARY_MODEL = 'glm-4-plus'
const TIER_CONFIG: Record<QualityTier, ModelConfig> = {
  fast: { provider: 'zai-gw', model: PRIMARY_MODEL, temperature: 0.3, outputLimit: 600 },
  balanced: { provider: 'zai-gw', model: PRIMARY_MODEL, temperature: 0.4, outputLimit: 800 },
  premium: { provider: 'zai-gw', model: PRIMARY_MODEL, temperature: 0.45, outputLimit: 1200 },
}

export function modelConfigForTier(tier: QualityTier, overrides?: Partial<ModelConfig>): ModelConfig {
  return { ...TIER_CONFIG[tier], ...overrides }
}

// Illustrative pricing per 1M tokens for cost accounting (built-in gateway is platform-included;
// figures kept for usage dashboards and budget alerts).
const PRICING: Record<string, { in: number; out: number }> = {
  [PRIMARY_MODEL]: { in: 0.6, out: 0.6 },
  'deepseek/deepseek-chat': { in: 0.14, out: 0.28 },
  'qwen/qwen3.7-flash': { in: 0.03, out: 0.06 },
}

export function estimateCostUsd(model: string, tokensIn: number, tokensOut: number): number {
  const p = PRICING[model] ?? { in: 0.5, out: 1.5 }
  const cost = (tokensIn / 1_000_000) * p.in + (tokensOut / 1_000_000) * p.out
  return Math.round(cost * 1_000_000) / 1_000_000
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4))
}

function openRouterKey(): string | null {
  return process.env.OPENROUTER_API_KEY || null
}

// ---------------------------------------------------------------------------
// z-ai SDK (primary provider — always available)
// ---------------------------------------------------------------------------

// A ZAI instance constructed directly from a JSON config (env-var based).
// On serverless hosts (Vercel/Lambda) the filesystem is read-only, so the
// SDK's file-based ZAI.create() cannot be used — we build the instance from
// the ZAI_CONFIG environment variable instead. The runtime constructor is
// identical to what create() produces; only the TS type marks it private.
function zaiFromEnv() {
  const raw = process.env.ZAI_CONFIG
  if (!raw) return null
  try {
    const cfg = JSON.parse(raw)
    if (!cfg?.baseUrl || !cfg?.apiKey) return null
    const Ctor = ZAI as unknown as new (c: typeof cfg) => Awaited<ReturnType<typeof ZAI.create>>
    return new Ctor(cfg)
  } catch {
    return null
  }
}

let zaiInstance: Awaited<ReturnType<typeof ZAI.create>> | null = null
async function getZai() {
  if (!zaiInstance) {
    zaiInstance = zaiFromEnv() ?? (await ZAI.create())
  }
  return zaiInstance
}

/** Circuit breaker for the internal gateway: when a network-level failure
 *  proves the gateway is unreachable from this host (e.g. serverless), skip
 *  it for 5 minutes so every request does not re-pay the failure delay. */
let zaiUnreachableUntil = 0
const ZAI_CIRCUIT_MS = 5 * 60 * 1000
function zaiCircuitOpen() {
  return Date.now() < zaiUnreachableUntil
}
function markZaiUnreachable() {
  zaiUnreachableUntil = Date.now() + ZAI_CIRCUIT_MS
  resetZai()
}
function markZaiReachable() {
  zaiUnreachableUntil = 0
}

/** Shared accessor — also used by the voice routes (TTS/ASR). */
export async function getZaiInstance() {
  return getZai()
}

// Reset the cached SDK instance so the NEXT call recreates it. Used after a
// failed request — the instance can end up in a broken state (e.g. expired
// internal auth) and recreating it is the reliable recovery path.
function resetZai() {
  zaiInstance = null
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function generateViaZai(opts: GenerateOptions, cfg: ModelConfig): Promise<GenerateResult> {
  const zai = await getZai()
  const completion = await zai.chat.completions.create({
    messages: opts.messages,
    temperature: opts.temperature ?? cfg.temperature,
    max_tokens: opts.maxTokens ?? cfg.outputLimit,
    thinking: { type: opts.thinking ? 'enabled' : 'disabled' },
  })
  const content: string = completion?.choices?.[0]?.message?.content ?? ''
  if (!content) throw new Error('Empty response from model')
  const tokensIn = completion?.usage?.prompt_tokens ?? estimateTokens(opts.messages.map((m) => m.content).join('\n'))
  const tokensOut = completion?.usage?.completion_tokens ?? estimateTokens(content)
  return { content, tokensIn, tokensOut, model: completion?.model || PRIMARY_MODEL, provider: 'zai-gw' }
}

async function* generateViaZaiStream(opts: GenerateOptions, cfg: ModelConfig): AsyncGenerator<string> {
  const zai = await getZai()
  const res = await zai.chat.completions.create({
    messages: opts.messages,
    temperature: opts.temperature ?? cfg.temperature,
    max_tokens: opts.maxTokens ?? cfg.outputLimit,
    stream: true,
    thinking: { type: opts.thinking ? 'enabled' : 'disabled' },
  })
  // SDK returns a ReadableStream of OpenAI-compatible SSE chunks
  const stream: ReadableStream = res instanceof ReadableStream ? res : (res?.body instanceof ReadableStream ? res.body : null)
  if (!stream) throw new Error('No stream from model')

  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let yielded = false
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() || ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const data = trimmed.slice(5).trim()
      if (!data || data === '[DONE]') continue
      try {
        const parsed = JSON.parse(data)
        const delta = parsed?.choices?.[0]?.delta?.content
        if (delta) { yielded = true; yield delta as string }
      } catch {
        // partial JSON — skip
      }
    }
  }
  if (!yielded) throw new Error('Stream produced no content')
}

/** Helper so the stream generator can throw the original error object. */
function lastStreamError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e))
}

// ---------------------------------------------------------------------------
// OpenRouter (optional secondary provider)
// ---------------------------------------------------------------------------

async function generateViaOpenRouter(opts: GenerateOptions, model: string): Promise<GenerateResult> {
  const key = openRouterKey()
  if (!key) throw new Error('OPENROUTER_API_KEY not configured')
  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      'X-Title': 'AgentsLIN',
    },
    body: JSON.stringify({
      model,
      messages: opts.messages,
      temperature: opts.temperature ?? 0.4,
      max_tokens: opts.maxTokens ?? 800,
    }),
    signal: AbortSignal.timeout(120000),
  })
  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`OpenRouter ${res.status}: ${errText.slice(0, 200)}`)
  }
  const data = await res.json()
  const content = data?.choices?.[0]?.message?.content ?? ''
  if (!content) throw new Error('Empty response from model')
  return {
    content,
    tokensIn: data?.usage?.prompt_tokens ?? estimateTokens(opts.messages.map((m) => m.content).join('\n')),
    tokensOut: data?.usage?.completion_tokens ?? estimateTokens(content),
    model,
    provider: 'openrouter',
  }
}

// ---------------------------------------------------------------------------
// Public API — provider chain: zai-gw first, OpenRouter as fallback
// ---------------------------------------------------------------------------

// How many times we retry the built-in gateway before giving up. Transient
// gateway hiccups (momentary overload, stale internal auth) recover on a
// fresh attempt — and resetZai() between attempts recreates the SDK instance.
const ZAI_RETRIES = 2

/** Network-level failures ("fetch failed", DNS, unreachable) — retrying these
 *  just burns seconds before the fallback provider can take over, and on
 *  external hosts (Vercel/Lambda) the internal gateway is simply unreachable. */
function isNetworkError(e: unknown): boolean {
  const msg = e instanceof Error ? `${e.message} ${e.cause ?? ''}` : String(e)
  return /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|network|unreachable/i.test(msg)
}

export async function generate(opts: GenerateOptions, config?: ModelConfig): Promise<GenerateResult> {
  const cfg = config ?? TIER_CONFIG.balanced

  let lastError: Error | null = null
  if (!zaiCircuitOpen()) {
    for (let attempt = 0; attempt <= ZAI_RETRIES; attempt++) {
      try {
        const r = await generateViaZai(opts, cfg)
        markZaiReachable()
        return r
      } catch (e) {
        lastError = e as Error
        // Broken instance? Drop it so the next attempt rebuilds it.
        resetZai()
        // Network-level failure: the internal gateway is unreachable from this
        // host (e.g. serverless) — open the circuit, go straight to fallback.
        if (isNetworkError(e)) { markZaiUnreachable(); break }
        if (attempt < ZAI_RETRIES) await sleep(400 * (attempt + 1))
      }
    }
  }

  // OpenRouter fallback whenever a key is configured (any model config).
  if (openRouterKey()) {
    const orModel = cfg.provider === 'openrouter' ? cfg.model : 'deepseek/deepseek-chat'
    try { return await generateViaOpenRouter(opts, orModel) } catch (e) { lastError = e as Error }
    if (cfg.fallback && cfg.fallback !== orModel) {
      try { return await generateViaOpenRouter(opts, cfg.fallback) } catch (e) { lastError = e as Error }
    }
  }

  throw lastError ?? new Error('All providers failed')
}

export async function* generateStream(opts: GenerateOptions, config?: ModelConfig): AsyncGenerator<string> {
  const cfg = config ?? TIER_CONFIG.balanced

  // Primary: real streaming through the built-in gateway
  if (!zaiCircuitOpen()) {
    let streamed = false
    try {
      for await (const chunk of generateViaZaiStream(opts, cfg)) {
        streamed = true
        yield chunk
      }
      markZaiReachable()
      return
    } catch (e) {
      // If part of the answer was already streamed to the caller, we CANNOT
      // retry with a full non-streaming response — that would duplicate the
      // text. Surface the error instead and let the caller's banner handle it.
      if (streamed) throw e
      // Nothing streamed yet — fall through to the fallbacks.
      resetZai()
      if (isNetworkError(e)) {
        markZaiUnreachable()
      } else {
        // Secondary: non-streaming through zai with retry, simulate chunks for a streaming UX
        let failed = false
        for (let attempt = 0; attempt <= ZAI_RETRIES; attempt++) {
          try {
            const result = await generateViaZai(opts, cfg)
            markZaiReachable()
            for (const word of result.content.split(/(\s+)/)) yield word
            return
          } catch (e2) {
            resetZai()
            if (isNetworkError(e2)) { markZaiUnreachable(); failed = true; break }
            if (attempt < ZAI_RETRIES) await sleep(400 * (attempt + 1))
          }
        }
        if (failed && !openRouterKey()) throw lastStreamError(e)
      }
    }
  }

  // Tertiary: OpenRouter (if configured) — simulate streaming chunks
  if (openRouterKey()) {
    const orModel = cfg.provider === 'openrouter' ? cfg.model : 'deepseek/deepseek-chat'
    try {
      const result = await generateViaOpenRouter(opts, orModel)
      for (const word of result.content.split(/(\s+)/)) yield word
      return
    } catch (e) {
      if (cfg.fallback && cfg.fallback !== orModel) {
        try {
          const result = await generateViaOpenRouter(opts, cfg.fallback)
          for (const word of result.content.split(/(\s+)/)) yield word
          return
        } catch {
          /* fall through to throw */
        }
      }
      throw e
    }
  }

  // All providers failed. This reads as a normal reply so the visitor still
  // gets a graceful answer instead of a hard error.
  console.error('[ai-gateway] all providers failed for stream request')
  yield `I apologize, I'm having trouble responding right now. Please try again in a moment.`
}

// Structured output helper: ask the model to return JSON, parse defensively.
export async function generateJSON<T = any>(
  systemPrompt: string,
  userPrompt: string,
  config?: ModelConfig,
): Promise<T | null> {
  const result = await generate({
    messages: [
      { role: 'system', content: systemPrompt + '\n\nReturn ONLY valid JSON, no markdown fences, no commentary. Do not show your reasoning.' },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.2,
    maxTokens: 3000,
    thinking: true,
  }, config)
  return safeParseJSON<T>(result.content)
}

export function safeParseJSON<T = any>(text: string): T | null {
  if (!text) return null
  let t = text.trim()
  t = t.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim()
  const start = t.indexOf('{')
  const startArr = t.indexOf('[')
  let s = start
  let isArr = false
  if (startArr !== -1 && (start === -1 || startArr < start)) {
    s = startArr
    isArr = true
  }
  if (s === -1) return null
  const e = t.lastIndexOf(isArr ? ']' : '}')
  if (e === -1 || e < s) return null
  const slice = t.slice(s, e + 1)
  try {
    return JSON.parse(slice) as T
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Web research (real web search + page reading via the built-in gateway)
// ---------------------------------------------------------------------------

export interface WebSearchResult {
  url: string
  name: string
  snippet: string
  host: string
}

export async function webSearch(query: string, num = 4): Promise<WebSearchResult[]> {
  try {
    const zai = await getZai()
    const results = await zai.functions.invoke('web_search', { query, num })
    if (!Array.isArray(results)) return []
    return results.map((r: any) => ({
      url: r.url || '',
      name: r.name || '',
      snippet: r.snippet || '',
      host: r.host_name || '',
    })).filter((r) => r.url)
  } catch {
    return []
  }
}

export async function readWebPage(url: string): Promise<{ title: string; text: string; url: string } | null> {
  try {
    const zai = await getZai()
    const result = await zai.functions.invoke('page_reader', { url })
    const html: string = result?.data?.html || ''
    if (!html) return null
    // Strip HTML to readable text
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 6000)
    if (!text) return null
    return { title: result?.data?.title || url, text, url }
  } catch {
    return null
  }
}
