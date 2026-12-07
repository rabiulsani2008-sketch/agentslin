import { getDemoSessionToken } from '@/lib/demo/seed'
import { setSessionCookie } from '@/lib/session'
import { apiOk, apiError } from '@/lib/api'
import { rateLimitByIp } from '@/lib/rate-limit'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: Request) {
  // Rate limit: generous so people actively testing the demo (often clicking
  // through it repeatedly, sometimes behind a shared gateway IP) are never
  // locked out. 30 demo starts per IP per hour.
  const rl = rateLimitByIp(req, 'demo', 30, 60 * 60 * 1000)
  if (!rl.allowed) return apiError('Too many demo requests. Please try again later.', 429)

  const token = await getDemoSessionToken()
  await setSessionCookie(token)
  return apiOk({ demo: true })
}
