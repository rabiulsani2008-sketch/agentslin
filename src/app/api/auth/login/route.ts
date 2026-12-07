import { db } from '@/lib/db'
import { verifyPassword, newSessionToken } from '@/lib/auth-crypto'
import { setSessionCookie } from '@/lib/session'
import { apiOk, apiError, getBody } from '@/lib/api'
import { rateLimitByIp } from '@/lib/rate-limit'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: Request) {
  // Rate limit: 10 login attempts per IP per 15 minutes
  const rl = rateLimitByIp(req, 'login', 10, 15 * 60 * 1000)
  if (!rl.allowed) return apiError('Too many login attempts. Please try again later.', 429)

  const { email, password } = await getBody(req)
  if (!email || !password) return apiError('Email and password are required', 400)
  const user = await db.user.findUnique({ where: { email } })
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return apiError('Invalid email or password', 401)
  }
  const token = newSessionToken()
  await db.session.create({
    data: { userId: user.id, token, expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30) },
  })
  await setSessionCookie(token)
  return apiOk({ user: { id: user.id, email: user.email, name: user.name } })
}
