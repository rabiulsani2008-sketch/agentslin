import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'

export async function apiError(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status })
}

export async function apiOk(data: unknown, status = 200) {
  return NextResponse.json(data, { status })
}

export async function withAuth<T>(
  handler: (userId: string) => Promise<T | NextResponse>,
): Promise<T | NextResponse> {
  const user = await getCurrentUser()
  if (!user) return apiError('Unauthorized', 401)
  try {
    return await handler(user.id)
  } catch (e: any) {
    if (e?.message === 'NO_WORKSPACE') return apiError('No workspace found', 404)
    if (e?.message === 'UNAUTHORIZED') return apiError('Unauthorized', 401)
    return apiError(e?.message || 'Server error', 500)
  }
}

export async function getBody(req: Request): Promise<any> {
  try {
    return await req.json()
  } catch {
    return {}
  }
}

export function qs(req: Request, key: string): string | null {
  const url = new URL(req.url)
  return url.searchParams.get(key)
}
