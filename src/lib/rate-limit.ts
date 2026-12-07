// Simple in-memory rate limiter for MVP. For production, use Redis or similar.
// Tracks requests per IP+endpoint with a sliding window.

const buckets = new Map<string, { count: number; resetAt: number }>()

interface RateLimitResult { allowed: boolean; remaining: number; resetAt: number }

export function rateLimit(key: string, maxRequests: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  const bucket = buckets.get(key)

  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: maxRequests - 1, resetAt: now + windowMs }
  }

  bucket.count++
  if (bucket.count > maxRequests) {
    return { allowed: false, remaining: 0, resetAt: bucket.resetAt }
  }

  return { allowed: true, remaining: maxRequests - bucket.count, resetAt: bucket.resetAt }
}

// Convenience: rate limit by IP from a request
export function rateLimitByIp(req: Request, endpoint: string, maxRequests: number, windowMs: number): RateLimitResult {
  const fwd = req.headers.get('x-forwarded-for')
  const ip = fwd ? fwd.split(',')[0].trim() : 'unknown'
  return rateLimit(`${endpoint}:${ip}`, maxRequests, windowMs)
}

// Clean up expired buckets periodically (every 5 minutes)
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now()
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt < now) buckets.delete(key)
    }
  }, 5 * 60 * 1000)
}
