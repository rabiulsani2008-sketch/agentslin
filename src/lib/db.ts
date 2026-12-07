import { PrismaClient } from '@prisma/client'
import { existsSync } from 'fs'
import { join } from 'path'

// Resolve the SQLite database URL robustly across environments:
//  - Dev sandbox: DATABASE_URL is an absolute path (file:/home/z/my-project/db/custom.db).
//  - Standalone production build (.next/standalone): the build script copies the
//    db/ folder next to server.js, but the app may run from a different working
//    directory. If the configured absolute path does not exist there, we probe
//    well-known fallback locations and always hand Prisma an ABSOLUTE file URL,
//    avoiding all relative-path ambiguity.
function resolveDatabaseUrl(): string | undefined {
  const url = process.env.DATABASE_URL
  if (!url || !url.startsWith('file:')) return undefined
  const filePath = url.slice('file:'.length)
  // 1. The configured path exists — use it as-is (dev + in-sandbox production).
  if (existsSync(filePath)) return url
  // 2. Standalone deployed elsewhere — locate the db relative to the process.
  const fileName = filePath.split('/').pop() || 'custom.db'
  const candidates = [
    join(process.cwd(), filePath.replace(/^\/+/, '')), // cwd + tail of original path
    join(process.cwd(), 'db', fileName),               // ./db/custom.db (standalone layout)
    join(process.cwd(), '..', 'db', fileName),
    join('/home/z/my-project', 'db', fileName),        // sandbox project root
  ]
  for (const c of candidates) {
    if (existsSync(c)) return 'file:' + c
  }
  // Nothing found — pass the original through so Prisma surfaces a clear error.
  return url
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

const resolvedUrl = resolveDatabaseUrl()

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['query'],
    ...(resolvedUrl ? { datasources: { db: { url: resolvedUrl } } } : {}),
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
