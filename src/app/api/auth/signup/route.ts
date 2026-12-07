import { db } from '@/lib/db'
import { hashPassword, verifyPassword, newSessionToken } from '@/lib/auth-crypto'
import { setSessionCookie } from '@/lib/session'
import { apiOk, apiError, getBody } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: Request) {
  const { email, password, name, ownerType, businessName } = await getBody(req)
  if (!email || !password || !name) return apiError('Email, password and name are required', 400)
  if (password.length < 6) return apiError('Password must be at least 6 characters', 400)

  const existing = await db.user.findUnique({ where: { email } })
  if (existing) return apiError('An account with this email already exists', 409)

  const user = await db.user.create({
    data: { email, name, passwordHash: hashPassword(password) },
  })

  const slug = (businessName || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + user.id.slice(-6)
  const wsName = businessName || (ownerType === 'client' ? `${name}'s Client` : `${name}'s Workspace`)
  const workspace = await db.workspace.create({
    data: {
      name: wsName,
      slug,
      ownerType: ownerType === 'client' ? 'client' : 'business',
      ownerId: user.id,
      members: { create: { userId: user.id, role: 'owner' } },
    },
  })

  const token = newSessionToken()
  await db.session.create({
    data: { userId: user.id, token, expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30) },
  })
  await setSessionCookie(token)

  await db.auditLog.create({ data: { userId: user.id, workspaceId: workspace.id, action: 'user.signup', entity: 'user', entityId: user.id } })

  return apiOk({ user: { id: user.id, email: user.email, name: user.name }, workspaceId: workspace.id })
}
