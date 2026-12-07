import { db } from '@/lib/db'
import { clearSessionCookie, getCurrentUser } from '@/lib/session'
import { apiOk, apiError, getBody } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (user) {
    const { all } = await getBody(req)
    if (all) {
      await db.session.deleteMany({ where: { userId: user.id } })
    } else {
      const cookieStore = await import('next/headers').then((m) => m.cookies())
      const token = (await cookieStore).get('rf_session')?.value
      if (token) await db.session.deleteMany({ where: { token } }).catch(() => {})
    }
  }
  await clearSessionCookie()
  return apiOk({ ok: true })
}
