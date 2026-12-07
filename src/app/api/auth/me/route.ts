import { getCurrentUser, getUserWorkspaces } from '@/lib/session'
import { apiOk, apiError } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET() {
  const user = await getCurrentUser()
  if (!user) return apiOk({ user: null, workspaces: [] })
  const workspaces = await getUserWorkspaces(user.id)
  return apiOk({ user, workspaces })
}
