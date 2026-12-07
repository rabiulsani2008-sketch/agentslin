import { getZaiInstance } from '@/lib/ai/gateway'
import { getBody } from '@/lib/api'
import { rateLimitByIp } from '@/lib/rate-limit'
import { analyseVoiceText } from '@/lib/voice-text'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// POST /api/voice/speak — text-to-speech via real TTS (natural voice, WAV).
// Public (works for the embeddable widget too), rate-limited to prevent abuse.
// Body: { text: string, voice?: string, speed?: number }
//
// The text is sanitised (markdown/emoji/symbols stripped, money & units
// normalised) because the engine garbles those. Bangla-heavy text is refused
// with 422 + { error: 'voice-unsupported-language' } so the client can fall
// back to the browser's Bangla speechSynthesis voice — the server engine
// would turn Bengali script into nonsense syllables.
export async function POST(req: Request) {
  const rl = rateLimitByIp(req, 'voice-speak', 30, 10 * 60 * 1000)
  if (!rl.allowed) {
    return Response.json({ error: 'Too many requests. Please wait a moment.' }, {
      status: 429,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  }

  const body = await getBody(req)
  const { text, bangla } = analyseVoiceText((body?.text as string) || '')
  if (!text) {
    return Response.json({ error: 'text required' }, {
      status: 400,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  }
  if (bangla) {
    return Response.json({ error: 'voice-unsupported-language', code: 'BANGLA' }, {
      status: 422,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  }

  try {
    const zai = await getZaiInstance()
    const response = await zai.audio.tts.create({
      input: text,
      voice: 'tongtong',
      speed: Math.min(2, Math.max(0.5, Number(body?.speed) || 1.0)),
      response_format: 'wav',
      stream: false,
    })
    const arrayBuffer = await response.arrayBuffer()
    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': String(arrayBuffer.byteLength),
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
      },
    })
  } catch {
    return Response.json({ error: 'Speech synthesis failed.' }, {
      status: 502,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  }
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  })
}
