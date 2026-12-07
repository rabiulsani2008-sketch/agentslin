// Post-build patch for the Next.js standalone server entry (.next/standalone/server.js).
//
// WHY: container runtimes (Docker etc.) set the HOSTNAME env var to the container ID
// (e.g. "c-6b145303-..."). The generated Next standalone server does:
//     const hostname = process.env.HOSTNAME || '0.0.0.0'
// so on the deployment cloud it binds ONLY to the container's internal IP — never to
// 0.0.0.0 / localhost. The platform's Caddy gateway proxies localhost:3000, gets
// connection refused, and the deployment health check fails ("Sorry, there was a
// problem deploying the code").
//
// This script rewrites the binding to a constant '0.0.0.0' so the server always
// listens on all interfaces, whatever HOSTNAME is set to by the runtime.
// It runs as part of `bun run build` right after `next build` (see package.json).

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const file = join(process.cwd(), '.next', 'standalone', 'server.js')

let src
try {
  src = readFileSync(file, 'utf8')
} catch {
  console.error('[patch-standalone] ERROR: .next/standalone/server.js not found — did `next build` succeed?')
  process.exit(1)
}

if (!src.includes('process.env.HOSTNAME')) {
  console.log('[patch-standalone] server.js has no HOSTNAME reference — nothing to patch (already safe).')
  process.exit(0)
}

let count = 0
src = src.replace(/process\.env\.HOSTNAME/g, () => {
  count++
  return "'0.0.0.0'"
})

writeFileSync(file, src)
console.log(`[patch-standalone] Patched server.js: forced bind to 0.0.0.0 (${count} substitution${count === 1 ? '' : 's'}).`)
