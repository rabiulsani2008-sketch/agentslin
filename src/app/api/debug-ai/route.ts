// Temporary diagnostics endpoint — reports only booleans/status codes,
// never any secret values. Used to debug the production AI connection.
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const out: Record<string, unknown> = {}

  // 1. Is the env var present and parseable?
  const raw = process.env.ZAI_CONFIG
  out.envPresent = !!raw
  let cfg: any = null
  if (raw) {
    try {
      cfg = JSON.parse(raw)
      out.envParses = true
      out.hasBaseUrl = !!cfg.baseUrl
      out.hasApiKey = !!cfg.apiKey
      out.hasToken = !!cfg.token
    } catch {
      out.envParses = false
    }
  }

  // 2. Can we reach the AI gateway from this runtime?
  if (cfg?.baseUrl) {
    try {
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
          'X-Z-AI-From': 'Z',
          ...(cfg.chatId ? { 'X-Chat-Id': String(cfg.chatId) } : {}),
          ...(cfg.userId ? { 'X-User-Id': String(cfg.userId) } : {}),
          ...(cfg.token ? { 'X-Token': String(cfg.token) } : {}),
        },
        body: JSON.stringify({
          model: 'glm-4-plus',
          messages: [{ role: 'user', content: 'Say OK' }],
          max_tokens: 10,
          thinking: { type: 'disabled' },
        }),
        signal: AbortSignal.timeout(20000),
      })
      out.gatewayStatus = res.status
      if (res.ok) {
        const j: any = await res.json()
        out.aiReplied = !!j?.choices?.[0]?.message?.content
      } else {
        out.gatewayBody = (await res.text()).slice(0, 200)
      }
    } catch (e: any) {
      out.gatewayError = String(e?.message || e?.cause?.code || e).slice(0, 300)
    }
  }

  return Response.json(out)
}
