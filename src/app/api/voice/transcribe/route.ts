import { getZaiInstance } from '@/lib/ai/gateway'
import { getBody } from '@/lib/api'
import { rateLimitByIp } from '@/lib/rate-limit'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// POST /api/voice/transcribe — speech-to-text via real ASR.
// Public (works for the embeddable widget too), rate-limited to prevent abuse.
// Body: { audio: <base64 wav/webm/mp3> }
export async function POST(req: Request) {
  const rl = rateLimitByIp(req, 'voice-transcribe', 30, 10 * 60 * 1000)
  if (!rl.allowed) {
    return Response.json({ error: 'Too many requests. Please wait a moment.' }, {
      status: 429,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  }

  const body = await getBody(req)
  const audio = body?.audio as string | undefined
  if (!audio || typeof audio !== 'string' || audio.length < 100) {
    return Response.json({ error: 'audio (base64) required' }, {
      status: 400,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  }

  try {
    const zai = await getZaiInstance()
    const response = await zai.audio.asr.create({ file_base64: audio })
    const text: string = (response?.text || '').trim()
    if (!text) {
      return Response.json({ error: 'Could not understand the audio. Please try again.', text: '' }, {
        status: 422,
        headers: { 'Access-Control-Allow-Origin': '*' },
      })
    }
    return Response.json({ text }, { headers: { 'Access-Control-Allow-Origin': '*' } })
  } catch (e: any) {
    return Response.json({ error: 'Transcription failed. Please try typing instead.' }, {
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
