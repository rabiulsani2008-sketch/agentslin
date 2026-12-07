'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

/** Scroll-into-view reveal wrapper — subtle fade+rise as sections enter. */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode
  delay?: number
  className?: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

/* Small shared pieces for the landing page: section headings + the
   animation-loop helpers used by the "how it works" mini-UIs. */
export function SectionHeading({
  eyebrow,
  title,
  sub,
  align = 'left',
}: {
  eyebrow: string
  title: string
  sub?: string
  align?: 'left' | 'center'
}) {
  return (
    <div className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      <div className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
        {eyebrow}
      </div>
      <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        {title}
      </h2>
      {sub && (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{sub}</p>
      )}
    </div>
  )
}

/** Returns a key that increments every `intervalMs` — remounting children
 *  keyed on it replays their entrance animations in an endless loop.
 *  Pass `enabled: false` (e.g. under prefers-reduced-motion) to freeze it. */
export function useCycleKey(intervalMs: number, enabled = true) {
  const [key, setKey] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const id = setInterval(() => setKey((k) => k + 1), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs, enabled])
  return key
}

/** True when the user prefers reduced motion (never called during SSR). */
export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** Reactive version of `prefersReducedMotion` — updates live if the user
 *  changes their OS setting while the page is open. */
export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/** Types `text` out character-by-character once mounted.
 *  Respects prefers-reduced-motion by rendering the full text instantly. */
export function TypedText({
  text,
  speed = 80,
  className,
}: {
  text: string
  speed?: number
  className?: string
}) {
  const [count, setCount] = useState(() => (prefersReducedMotion() ? text.length : 0))

  useEffect(() => {
    if (prefersReducedMotion()) return
    let i = 0
    const id = setInterval(() => {
      i += 1
      setCount(i)
      if (i >= text.length) clearInterval(id)
    }, speed)
    return () => clearInterval(id)
  }, [text, speed])

  return <span className={className}>{text.slice(0, count)}</span>
}
