import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// POST feedback on an AI message — verifies the message belongs to the caller's workspace
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  const body = await getBody(req)
  const { messageId, rating, reasons, note } = body as { messageId: string; rating: 'helpful' | 'needs_improvement'; reasons?: string[]; note?: string }
  if (!messageId || !rating) return apiError('messageId and rating required', 400)
  if (!['helpful', 'needs_improvement'].includes(rating)) return apiError('Invalid rating', 400)

  // CRITICAL: verify the message belongs to this workspace via conversation
  const message = await db.message.findFirst({
    where: { id: messageId, conversation: { workspaceId: ws.id } },
  })
  if (!message) return apiError('Message not found in this workspace', 404)

  const existing = await db.feedback.findUnique({ where: { messageId } })
  if (existing) {
    const updated = await db.feedback.update({ where: { messageId }, data: { userId: user.id, rating, reasons: reasons ? JSON.stringify(reasons) : null, note: note || null } })
    return apiOk({ feedback: updated })
  }
  const feedback = await db.feedback.create({ data: { messageId, userId: user.id, rating, reasons: reasons ? JSON.stringify(reasons) : null, note: note || null } })
  return apiOk({ feedback })
}
