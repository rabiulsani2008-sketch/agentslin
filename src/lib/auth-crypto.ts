import { createHmac, randomBytes, timingSafeEqual } from 'crypto'

// Simple, secure-enough password hashing for MVP using Node crypto (PBKDF2).
// Avoids extra bcrypt dependency.

const ITERATIONS = 100_000
const KEYLEN = 32
const SALT_LEN = 16

export function hashPassword(password: string): string {
  const salt = randomBytes(SALT_LEN).toString('hex')
  const hash = pbkdf2(password, salt, ITERATIONS, KEYLEN)
  return `pbkdf2$${ITERATIONS}$${salt}$${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const parts = stored.split('$')
    if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false
    const iterations = parseInt(parts[1], 10)
    const salt = parts[2]
    const expected = parts[3]
    const actual = pbkdf2(password, salt, iterations, KEYLEN)
    return timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'))
  } catch {
    return false
  }
}

function pbkdf2(password: string, salt: string, iterations: number, keylen: number): string {
  // Use Web Crypto via node:crypto sync pbkdf2
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { pbkdf2Sync } = require('crypto')
  return pbkdf2Sync(password, salt, iterations, keylen, 'sha256').toString('hex')
}

export function newSessionToken(): string {
  return randomBytes(32).toString('hex')
}

// Get session secret.
// 1. SESSION_SECRET env var when provided (recommended).
// 2. Otherwise a random per-boot fallback: the deployment platform does not
//    package .env files, so production would otherwise hard-crash on every auth
//    call. A random unguessable secret keeps tokens safe; the only trade-off is
//    that sessions do not survive a server restart (users simply sign in again).
let fallbackSecret: string | null = null
function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET
  if (secret) return secret
  if (!fallbackSecret) fallbackSecret = randomBytes(32).toString('hex')
  return fallbackSecret
}

export function signToken(payload: string): string {
  const secret = getSessionSecret()
  const sig = createHmac('sha256', secret).update(payload).digest('hex')
  return `${payload}.${sig}`
}

export function verifyToken(token: string): string | null {
  const secret = getSessionSecret()
  const idx = token.lastIndexOf('.')
  if (idx === -1) return null
  const payload = token.slice(0, idx)
  const sig = token.slice(idx + 1)
  const expected = createHmac('sha256', secret).update(payload).digest('hex')
  try {
    if (timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'))) {
      return payload
    }
  } catch {
    /* ignore */
  }
  return null
}
