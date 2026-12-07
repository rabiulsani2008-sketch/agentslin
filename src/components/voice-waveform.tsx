'use client'

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

export type VoiceWaveformState = 'listening' | 'transcribing' | 'speaking' | 'idle'

interface VoiceWaveformProps {
  state: VoiceWaveformState
  /** Live level source (0..1) polled each frame while listening. */
  getLevel?: () => number
  bars?: number
  className?: string
  height?: number
  /** Any CSS color. Defaults to the app primary color. */
  color?: string
}

/** Deterministic pseudo-random in [0, 1) from an index — gives each bar its own personality. */
function pseudo(i: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/** Resolve `var(--primary)`-style values against the canvas' computed style. */
function resolveColor(candidate: string, probe: HTMLElement): string {
  if (!candidate.trim().startsWith('var(')) return candidate
  const prev = probe.style.color
  probe.style.color = candidate
  const resolved = getComputedStyle(probe).color
  probe.style.color = prev
  return resolved || candidate
}

/**
 * Canvas bar waveform that visualises voice state:
 * - listening: bars driven by the live mic level, red, alpha rises with amplitude
 * - transcribing / speaking: smooth synthetic sine motion in the primary (or provided) color
 * - idle: flat 3px bars, animation stopped
 */
export function VoiceWaveform({
  state,
  getLevel,
  bars = 28,
  className,
  height = 36,
  color = 'var(--primary)',
}: VoiceWaveformProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const heightsRef = useRef<number[]>([])
  // Keep the latest callbacks/props without restarting the animation loop
  const getLevelRef = useRef(getLevel)
  useEffect(() => { getLevelRef.current = getLevel })

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const size = { w: 0, h: height }

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      size.w = Math.max(1, Math.round(rect.width))
      size.h = Math.max(1, Math.round(rect.height || height))
      canvas.width = Math.round(size.w * dpr)
      canvas.height = Math.round(size.h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const barGeometry = () => {
      const gap = 3
      const barW = Math.max(1, (size.w - (bars - 1) * gap) / bars)
      return { gap, barW }
    }

    const drawBar = (x: number, y: number, w: number, h: number) => {
      const r = Math.min(w / 2, h / 2)
      ctx.beginPath()
      if (typeof (ctx as any).roundRect === 'function') {
        ;(ctx as any).roundRect(x, y, w, h, r)
      } else {
        // Manual rounded rect fallback for older browsers
        ctx.moveTo(x + r, y)
        ctx.arcTo(x + w, y, x + w, y + h, r)
        ctx.arcTo(x + w, y + h, x, y + h, r)
        ctx.arcTo(x, y + h, x, y, r)
        ctx.arcTo(x, y, x + w, y, r)
        ctx.closePath()
      }
      ctx.fill()
    }

    const paint = (fill: string, alpha: number, staticHeight?: number) => {
      const { w: W, h: H } = size
      ctx.clearRect(0, 0, W, H)
      const { gap, barW } = barGeometry()
      if (heightsRef.current.length !== bars) heightsRef.current = new Array(bars).fill(3)
      const hs = heightsRef.current
      ctx.fillStyle = fill
      for (let i = 0; i < bars; i++) {
        const h = staticHeight != null ? staticHeight : Math.max(2, Math.min(H, hs[i]))
        ctx.globalAlpha = alpha
        drawBar(i * (barW + gap), (H - h) / 2, barW, h)
      }
      ctx.globalAlpha = 1
    }

    resize()

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (state === 'idle' || reducedMotion) {
      // Static render: flat 3px idle bars, or mid-height bars for active states under reduced motion
      const resolved = state === 'listening' ? '#ef4444' : resolveColor(color, wrap)
      const h = state === 'idle' ? 3 : Math.max(3, Math.round(size.h * 0.5))
      paint(resolved, 0.5, h)
      const onResize = () => {
        resize()
        paint(resolved, 0.5, h)
      }
      const ro = new ResizeObserver(onResize)
      ro.observe(wrap)
      window.addEventListener('resize', onResize)
      return () => {
        ro.disconnect()
        window.removeEventListener('resize', onResize)
      }
    }

    // Animated states
    const fill = state === 'listening' ? '#ef4444' : resolveColor(color, wrap)
    let raf = 0
    const start = performance.now()

    const frame = (now: number) => {
      const { w: W, h: H } = size
      const t = (now - start) / 1000
      if (heightsRef.current.length !== bars) heightsRef.current = new Array(bars).fill(3)
      const hs = heightsRef.current

      if (state === 'listening') {
        const level = Math.max(0, Math.min(1, getLevelRef.current?.() ?? 0))
        const drive = Math.min(1, level * 1.7)
        for (let i = 0; i < bars; i++) {
          const env = 0.35 + 0.65 * pseudo(i) // static per-bar envelope
          const osc = 0.6 + 0.4 * Math.sin(t * (0.8 + pseudo(i + 7) * 1.6) + i) // slow organic wander
          const target = Math.min(H, 3 + (H - 3) * Math.min(1, drive * env * (0.55 + osc * 0.75)))
          hs[i] += (target - hs[i]) * 0.35 // lerp for fluid motion
        }
      } else {
        // Synthetic sine motion (no mic input): layered sines give an organic feel
        const amp = state === 'speaking' ? 0.34 : 0.2
        for (let i = 0; i < bars; i++) {
          const wi = 1.1 + pseudo(i) * 0.9
          const layered =
            Math.sin(t * wi * 2.2 + i * 0.5) * 0.7 + Math.sin(t * 1.3 + i * 0.23) * 0.3
          const target = Math.max(3, Math.min(H, H * 0.5 + H * amp * layered))
          hs[i] += (target - hs[i]) * 0.22
        }
      }

      ctx.clearRect(0, 0, W, H)
      const { gap, barW } = barGeometry()
      ctx.fillStyle = fill
      for (let i = 0; i < bars; i++) {
        const h = Math.max(2, Math.min(H, hs[i]))
        ctx.globalAlpha = state === 'listening' ? 0.45 + 0.55 * (h / H) : 0.55 + 0.35 * (h / H)
        drawBar(i * (barW + gap), (H - h) / 2, barW, h)
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)

    const onResize = () => resize()
    const ro = new ResizeObserver(onResize)
    ro.observe(wrap)
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [state, bars, height, color])

  return (
    <div ref={wrapRef} className={cn('w-full', className)} style={{ height }} aria-hidden="true">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  )
}
