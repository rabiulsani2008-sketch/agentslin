import { db } from '@/lib/db'
import { getCurrentUser, requireWorkspace, canEdit } from '@/lib/session'
import { apiOk, apiError, getBody, qs } from '@/lib/api'


export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

// GET: list channels (omnichannel integrations)
export async function GET(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  // Channels are stored as SystemSettings with key pattern: channel_<type>_<workspaceId>
  const settings = await db.systemSetting.findMany({
    where: { key: { startsWith: `channel_${ws.id}_` } },
  })
  const channels = settings.map((s) => {
    try { return JSON.parse(s.value) } catch { return null }
  }).filter(Boolean)
  return apiOk({ channels })
}

// POST: connect/disconnect a channel
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  const ws = await requireWorkspace(user.id, qs(req, 'workspaceId'))
  if (!canEdit(ws.role)) return apiError('You do not have edit access', 403)
  const body = await getBody(req)
  const { type, action, config } = body // type: 'facebook'|'discord'|'telegram'|'whatsapp'

  const key = `channel_${ws.id}_${type}`
  if (action === 'disconnect') {
    await db.systemSetting.deleteMany({ where: { key } })
    await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: `channel.disconnect.${type}`, entity: 'channel' } })
    return apiOk({ ok: true })
  }

  // Connect — store channel config
  const value = JSON.stringify({ type, connected: true, config, connectedAt: new Date().toISOString() })
  await db.systemSetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  })
  await db.auditLog.create({ data: { userId: user.id, workspaceId: ws.id, action: `channel.connect.${type}`, entity: 'channel' } })
  return apiOk({ ok: true })
}
