'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { Reveal } from './shared'

/* ------------------------------------------------------------------ *
 * "The intelligence inside" — a dark, visual-first section that shows
 * (rather than tells) how smart the system is:
 *
 *  - A large neural-processing canvas: customer messages route through
 *    understanding → context fusion → guardrails → grounded answers,
 *    with live signal pulses and guardrail catches.
 *  - Three live mini-canvases: mixture-of-experts parameter routing,
 *    vector retrieval over the knowledge graph, and the guardrail
 *    decision matrix.
 *
 * Everything is canvas-driven, DPR-aware, pauses off-screen / when the
 * tab is hidden, and freezes to a static frame under reduced motion.
 * ------------------------------------------------------------------ */

/** Deterministic pseudo-random in [0,1) from an index (stable layouts). */
function prand(i: number, salt = 0): number {
  const x = Math.sin(i * 12.9898 + 78.233 + salt * 37.719) * 43758.5453
  return x - Math.floor(x)
}

type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number) => void

/**
 * Canvas rAF engine: handles DPR sizing, visibility gating and the
 * reduced-motion static frame. Returns the canvas element ref.
 */
function useCanvasLoop(draw: DrawFn) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawRef = useRef(draw)
  useEffect(() => { drawRef.current = draw })
  const reducedRef = useRef(false)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    reducedRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let raf = 0
    let last = performance.now()
    let w = 0
    let h = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(rect.height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      w = rect.width
      h = rect.height
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    let visible = true
    const io = new IntersectionObserver((entries) => { visible = entries.some((e) => e.isIntersecting) }, { threshold: 0.05 })
    io.observe(canvas)

    let pageVisible = !document.hidden
    const onVis = () => { pageVisible = !document.hidden }
    document.addEventListener('visibilitychange', onVis)

    if (reducedRef.current) {
      // One static, fully-formed frame — no animation.
      drawRef.current(ctx, w, h, 4.2, 0)
    } else {
      const loop = (now: number) => {
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        if (visible && pageVisible && w > 0 && h > 0) {
          drawRef.current(ctx, w, h, now / 1000, dt)
        }
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    }

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  return ref
}

/* ================= the big one: neural processing pipeline ================= */

const PIPE_LAYERS = ['Message', 'Understanding', 'Context fusion', 'Guardrails', 'Grounded answer']
/** Compact labels for narrow (mobile) screens. */
const PIPE_LAYERS_SHORT = ['Msg', 'Meaning', 'Context', 'Guard', 'Answer']
const LAYER_NODES = [4, 5, 6, 5, 4]

interface Pulse {
  layer: number
  node: number       // index in layers[layer] — where the pulse is
  to: number         // destination index in layers[layer + 1] — where it travels
  u: number          // 0..1 progress towards `to`
  speed: number
  blocked: boolean
  dead: boolean
}

export function NeuralPipeline() {
  const nodesRef = useRef<Array<Array<{ x: number; y: number }>>>([])
  const edgesRef = useRef<Array<Array<{ from: number; to: number; w: number }>>>([])
  const pulsesRef = useRef<Pulse[]>([])
  const flashRef = useRef<Map<string, number>>(new Map())
  const spawnRef = useRef(0)

  const build = (w: number, h: number) => {
    const layers: Array<Array<{ x: number; y: number }>> = []
    const n = LAYER_NODES.length
    for (let l = 0; l < n; l++) {
      const arr: Array<{ x: number; y: number }> = []
      const count = LAYER_NODES[l]
      const x = w * (0.06 + (0.88 * l) / (n - 1))
      for (let i = 0; i < count; i++) {
        const y = h * (0.16 + (0.68 * i) / (count - 1)) + (prand(l * 10 + i, 3) - 0.5) * h * 0.06
        arr.push({ x, y })
      }
      layers.push(arr)
    }
    nodesRef.current = layers
    const edges: Array<Array<{ from: number; to: number; w: number }>> = []
    for (let l = 0; l < n - 1; l++) {
      const layerEdges: Array<{ from: number; to: number; w: number }> = []
      for (let i = 0; i < layers[l].length; i++) {
        for (let j = 0; j < layers[l + 1].length; j++) {
          const wgt = prand(l * 31 + i * 7 + j, 9)
          if (wgt > 0.32) layerEdges.push({ from: i, to: j, w: 0.04 + wgt * 0.22 })
        }
      }
      if (!layerEdges.length) layerEdges.push({ from: 0, to: 0, w: 0.12 })
      edges.push(layerEdges)
    }
    edgesRef.current = edges
  }

  const canvasRef = useCanvasLoop((ctx, w, h, t, dt) => {
    if (!nodesRef.current.length || Math.abs(nodesRef.current[0][0].x - w * 0.06) > 2) build(w, h)
    const layers = nodesRef.current
    const edges = edgesRef.current

    /** Pick a deterministic outgoing edge (destination index) for a node. */
    const pickTo = (l: number, node: number, salt: number): number => {
      const hops = (edges[l] || []).filter((e) => e.from === node)
      if (!hops.length) return 0
      return hops[Math.floor(prand(salt, 4) * hops.length) % hops.length].to
    }

    // spawn new signals
    spawnRef.current += dt
    if (spawnRef.current > 0.34 && layers.length) {
      spawnRef.current = 0
      const from = Math.floor(prand(t * 7.13, 1) * layers[0].length) % layers[0].length
      pulsesRef.current.push({
        layer: 0,
        node: from,
        to: pickTo(0, from, t * 13.3),
        u: 0,
        speed: 0.55 + prand(t * 3.7, 2) * 0.4,
        blocked: false,
        dead: false,
      })
    }

    // background grid
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    ctx.strokeStyle = 'rgba(148,163,184,0.05)'
    ctx.lineWidth = 1
    for (let gx = 0; gx < w; gx += 28) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke()
    }
    for (let gy = 0; gy < h; gy += 28) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke()
    }
    ctx.restore()

    // edges
    for (let l = 0; l < edges.length; l++) {
      for (const e of edges[l]) {
        const a = layers[l][e.from]
        const b = layers[l + 1][e.to]
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.bezierCurveTo(a.x + (b.x - a.x) * 0.5, a.y, a.x + (b.x - a.x) * 0.5, b.y, b.x, b.y)
        ctx.strokeStyle = `rgba(56,189,248,${e.w})`
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }

    // advance pulses
    const pulses = pulsesRef.current
    for (const p of pulses) {
      p.u += p.speed * dt
      while (p.u >= 1) {
        p.u -= 1
        // arrive at the destination node in the next layer
        p.node = p.to
        p.layer += 1
        flashRef.current.set(`${p.layer}:${p.node}`, 1)
        if (p.layer >= layers.length - 1) {
          // reached the output layer
          p.dead = true
          break
        }
        // guardrail verdict at layer 3
        if (p.layer === 3 && prand(t * 17.9 + p.node, 6) > 0.86) {
          p.blocked = true
          p.dead = true
          break
        }
        // choose the next leg
        p.to = pickTo(p.layer, p.node, t * 13.3 + p.layer * 5 + p.u)
      }
    }
    pulsesRef.current = pulses.filter((p) => !p.dead).slice(-14)

    // draw pulses (glowing dots travelling towards their destination node)
    for (const p of pulses) {
      const l = p.layer
      if (l + 1 >= layers.length) continue
      const a = layers[l][p.node]
      const target = layers[l + 1][p.to]
      if (!a || !target) continue
      const mx = a.x + (target.x - a.x) * 0.5
      const u = p.u
      const x = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * mx + u * u * target.x
      const y = (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * a.y + u * u * target.y
      const color = p.blocked ? '251,146,60' : '56,189,248'
      ctx.save()
      ctx.shadowBlur = 10
      ctx.shadowColor = `rgba(${color},0.9)`
      ctx.beginPath()
      ctx.arc(x, y, 2.6, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${color},0.95)`
      ctx.fill()
      ctx.restore()
    }

    // nodes (with decaying flash)
    for (let l = 0; l < layers.length; l++) {
      for (let i = 0; i < layers[l].length; i++) {
        const node = layers[l][i]
        const key = `${l}:${i}`
        const flash = flashRef.current.get(key) ?? 0
        if (flash > 0) flashRef.current.set(key, Math.max(0, flash - dt * 2.4))
        const isGuard = l === 3
        const base = isGuard ? '139,92,246' : l === 0 ? '52,211,153' : l === layers.length - 1 ? '52,211,153' : '56,189,248'
        const r = 3.2 + flash * 2.4
        if (flash > 0.05) {
          ctx.save()
          ctx.shadowBlur = 12 * flash
          ctx.shadowColor = `rgba(${base},0.8)`
          ctx.beginPath()
          ctx.arc(node.x, node.y, r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(${base},${0.55 + flash * 0.45})`
          ctx.fill()
          ctx.restore()
        } else {
          ctx.beginPath()
          ctx.arc(node.x, node.y, r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(${base},0.4)`
          ctx.fill()
        }
      }
    }
  })

  return (
    <div className="relative">
      <canvas ref={canvasRef} className="h-[280px] w-full sm:h-[340px]" aria-hidden="true" />
      {/* layer labels (HTML for crisp text — compact on mobile) */}
      <div className="mt-1 grid grid-cols-5 gap-1 px-1">
        {PIPE_LAYERS.map((label, i) => (
          <span
            key={label}
            className={cn(
              'truncate text-center text-[8px] font-semibold uppercase tracking-[0.02em] sm:text-[10px] sm:tracking-[0.08em]',
              i === 3 ? 'text-violet-300' : i === 0 || i === 4 ? 'text-emerald-300/90' : 'text-sky-300/90',
            )}
            title={label}
          >
            <span className="sm:hidden">{PIPE_LAYERS_SHORT[i]}</span>
            <span className="hidden sm:inline">{label}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/* ================= mini 1: mixture-of-experts parameter routing ================= */

const EXPERTS = ['Catalog', 'Policy', 'Tone', 'Safety']

export function ParamMixing() {
  const phaseRef = useRef(0)
  const pickRef = useRef({ a: 1, b: 2, wa: 0.62, wb: 0.38, cycle: 0 })

  const canvasRef = useCanvasLoop((ctx, w, h, t, dt) => {
    ctx.clearRect(0, 0, w, h)
    phaseRef.current += dt
    const P = pickRef.current
    if (phaseRef.current > 2.6) {
      phaseRef.current = 0
      P.cycle += 1
      let a = Math.floor(prand(P.cycle * 3.1, 11) * EXPERTS.length) % EXPERTS.length
      let b = (a + 1 + Math.floor(prand(P.cycle * 7.7, 12) * (EXPERTS.length - 1))) % EXPERTS.length
      if (b === a) b = (a + 1) % EXPERTS.length
      P.a = a; P.b = b
      P.wa = 0.5 + prand(P.cycle * 1.3, 13) * 0.38
      P.wb = 1 - P.wa
    }
    const mix = Math.min(1, phaseRef.current / 0.5)
    const ix = w * 0.1
    const iy = h / 2

    // input token
    ctx.save()
    ctx.shadowBlur = 10
    ctx.shadowColor = 'rgba(56,189,248,0.8)'
    ctx.beginPath()
    ctx.arc(ix, iy, 4, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(56,189,248,0.95)'
    ctx.fill()
    ctx.restore()
    ctx.font = '600 9px ui-sans-serif, system-ui'
    ctx.fillStyle = 'rgba(148,163,184,0.9)'
    ctx.textAlign = 'left'
    ctx.fillText('query', ix - 3, iy - 12)

    EXPERTS.forEach((name, i) => {
      const ey = h * (0.18 + (0.64 * i) / (EXPERTS.length - 1))
      const ex = w * 0.82
      const active = i === P.a || i === P.b
      const weight = i === P.a ? P.wa : i === P.b ? P.wb : 0
      const lvl = active ? weight * mix : 0.06

      // routing curve
      ctx.beginPath()
      ctx.moveTo(ix + 6, iy)
      ctx.bezierCurveTo(w * 0.45, iy, w * 0.5, ey, ex - 6, ey)
      ctx.strokeStyle = active
        ? `rgba(56,189,248,${0.12 + lvl * 0.75})`
        : 'rgba(148,163,184,0.07)'
      ctx.lineWidth = active ? 0.8 + weight * 2.2 : 0.8
      ctx.stroke()

      // travelling dashes on active links
      if (active) {
        ctx.save()
        ctx.setLineDash([3, 9])
        ctx.lineDashOffset = -t * 30 * (0.6 + weight)
        ctx.beginPath()
        ctx.moveTo(ix + 6, iy)
        ctx.bezierCurveTo(w * 0.45, iy, w * 0.5, ey, ex - 6, ey)
        ctx.strokeStyle = `rgba(125,211,252,${0.25 + lvl * 0.5})`
        ctx.lineWidth = 1.4
        ctx.stroke()
        ctx.restore()
      }

      // expert node
      ctx.beginPath()
      ctx.arc(ex, ey, active ? 5.5 : 3.6, 0, Math.PI * 2)
      if (active) {
        ctx.save()
        ctx.shadowBlur = 12 * weight
        ctx.shadowColor = 'rgba(56,189,248,0.9)'
        ctx.fillStyle = `rgba(56,189,248,${0.5 + weight * 0.5})`
        ctx.fill()
        ctx.restore()
      } else {
        ctx.fillStyle = 'rgba(148,163,184,0.25)'
        ctx.fill()
      }
      ctx.font = '600 9px ui-sans-serif, system-ui'
      ctx.textAlign = 'right'
      ctx.fillStyle = active ? 'rgba(226,232,240,0.95)' : 'rgba(148,163,184,0.4)'
      ctx.fillText(name, ex - 10, ey + 3)
      if (active) {
        ctx.fillStyle = 'rgba(125,211,252,0.85)'
        ctx.fillText(weight.toFixed(2), ex - 10, ey + 14)
      }
    })
  })

  return <canvas ref={canvasRef} className="h-[130px] w-full" aria-hidden="true" />
}

/* ================= mini 2: retrieval over the knowledge graph ================= */

export function RetrievalGraph() {
  const docsRef = useRef<Array<{ x: number; y: number }>>([])
  const phaseRef = useRef(0)
  const pickRef = useRef<Array<number>>([])

  const canvasRef = useCanvasLoop((ctx, w, h, t, dt) => {
    ctx.clearRect(0, 0, w, h)
    // (re)build doc cloud deterministically
    if (!docsRef.current.length) {
      const docs: Array<{ x: number; y: number }> = []
      for (let i = 0; i < 11; i++) {
        docs.push({
          x: w * (0.34 + prand(i, 21) * 0.6),
          y: h * (0.14 + prand(i, 22) * 0.74),
        })
      }
      docsRef.current = docs
    }
    const docs = docsRef.current
    phaseRef.current += dt
    if (phaseRef.current > 3 || !pickRef.current.length) {
      phaseRef.current = 0
      pickRef.current = [0, 1, 2]
      for (let k = 0; k < 3; k++) {
        pickRef.current[k] = Math.floor(prand(t * (3 + k * 1.7) + k, 30 + k) * docs.length) % docs.length
      }
    }
    const fade = Math.min(1, phaseRef.current / 0.45)

    const qx = w * 0.1
    const qy = h / 2

    // faint links to all docs
    for (let i = 0; i < docs.length; i++) {
      const d = docs[i]
      ctx.beginPath()
      ctx.moveTo(qx + 5, qy)
      ctx.lineTo(d.x, d.y)
      ctx.strokeStyle = 'rgba(148,163,184,0.06)'
      ctx.lineWidth = 0.8
      ctx.stroke()
    }

    for (let i = 0; i < docs.length; i++) {
      const d = docs[i]
      const hot = pickRef.current.includes(i)
      if (hot) {
        // thick animated link
        ctx.save()
        ctx.setLineDash([4, 8])
        ctx.lineDashOffset = -t * 34
        ctx.beginPath()
        ctx.moveTo(qx + 5, qy)
        ctx.lineTo(d.x, d.y)
        ctx.strokeStyle = `rgba(52,211,153,${0.25 + 0.55 * fade})`
        ctx.lineWidth = 1.6
        ctx.stroke()
        ctx.restore()
        ctx.beginPath()
        ctx.arc(d.x, d.y, 4.4 + fade * 1.2, 0, Math.PI * 2)
        ctx.save()
        ctx.shadowBlur = 12
        ctx.shadowColor = 'rgba(52,211,153,0.9)'
        ctx.fillStyle = 'rgba(52,211,153,0.95)'
        ctx.fill()
        ctx.restore()
      } else {
        ctx.beginPath()
        ctx.arc(d.x, d.y, 3, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(148,163,184,0.28)'
        ctx.fill()
      }
    }

    // query node
    ctx.save()
    ctx.shadowBlur = 12
    ctx.shadowColor = 'rgba(139,92,246,0.9)'
    ctx.beginPath()
    ctx.arc(qx, qy, 5, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(139,92,246,0.95)'
    ctx.fill()
    ctx.restore()
    ctx.font = '600 9px ui-sans-serif, system-ui'
    ctx.fillStyle = 'rgba(196,181,253,0.9)'
    ctx.textAlign = 'left'
    ctx.fillText('customer q', qx - 2, qy + 16)
  })

  return <canvas ref={canvasRef} className="h-[130px] w-full" aria-hidden="true" />
}

/* ================= mini 3: guardrail decision matrix ================= */

export function GuardrailMatrix() {
  const cellsRef = useRef<Array<Array<{ state: number; born: number }>>>([])
  const scanRef = useRef(0)

  const canvasRef = useCanvasLoop((ctx, w, h, t, dt) => {
    ctx.clearRect(0, 0, w, h)
    const COLS = 9
    const ROWS = 4
    if (!cellsRef.current.length) {
      cellsRef.current = Array.from({ length: ROWS }, () =>
        Array.from({ length: COLS }, () => ({ state: 0, born: -9 })),
      )
    }
    const cells = cellsRef.current
    scanRef.current = (scanRef.current + dt * 0.34) % (ROWS + 0.8)

    const pad = 6
    const cw = (w - pad * 2) / COLS
    const ch = (h - pad * 2) / ROWS

    for (let r = 0; r < ROWS; r++) {
      const scanned = scanRef.current > r + 1
      for (let c = 0; c < COLS; c++) {
        const cell = cells[r][c]
        if (scanned && cell.born < t - 4) {
          const roll = prand(r * 9.7 + c * 3.3 + Math.floor(scanRef.current * 10), 41)
          cell.state = roll > 0.93 ? 2 : 1
          cell.born = t
        }
        const x = pad + c * cw
        const y = pad + r * ch
        const age = t - cell.born
        let fill = 'rgba(148,163,184,0.10)'
        if (cell.state === 1) fill = 'rgba(52,211,153,0.55)'
        if (cell.state === 2) fill = `rgba(251,191,36,${0.65 + 0.25 * Math.sin(t * 6)})`
        ctx.beginPath()
        const rr = 2.5
        ctx.roundRect(x + 1.6, y + 1.6, cw - 3.2, ch - 3.2, rr)
        ctx.fillStyle = cell.state === 0 && scanned ? 'rgba(52,211,153,0.35)' : fill
        ctx.fill()
        if (cell.state === 2 && age < 0.5) {
          ctx.strokeStyle = 'rgba(251,191,36,0.7)'
          ctx.lineWidth = 1.4
          ctx.stroke()
        }
      }
    }

    // scanline
    const sy = pad + Math.min(ROWS, Math.max(0, scanRef.current)) * ch
    ctx.save()
    const grad = ctx.createLinearGradient(0, sy - 14, 0, sy)
    grad.addColorStop(0, 'rgba(139,92,246,0)')
    grad.addColorStop(1, 'rgba(139,92,246,0.35)')
    ctx.fillStyle = grad
    ctx.fillRect(0, sy - 14, w, 14)
    ctx.fillStyle = 'rgba(196,181,253,0.95)'
    ctx.fillRect(0, sy, w, 1.4)
    ctx.restore()
  })

  return <canvas ref={canvasRef} className="h-[130px] w-full" aria-hidden="true" />
}

/* ================= the section ================= */

function LiveCounter({ base, per }: { base: number; per: number }) {
  const [n, setN] = useState(base)
  useEffect(() => {
    const id = window.setInterval(() => setN((v) => v + Math.max(1, Math.round(per / 4))), 400)
    return () => window.clearInterval(id)
  }, [per])
  return <span className="tabular-nums">{n.toLocaleString()}</span>
}

export function IntelligenceSection() {
  const [routed, setRouted] = useState(12418)
  const [caught, setCaught] = useState(137)
  useEffect(() => {
    const id = window.setInterval(() => {
      setRouted((v) => v + 2)
      setCaught((v) => (Math.random() > 0.78 ? v + 1 : v))
    }, 600)
    return () => window.clearInterval(id)
  }, [])

  return (
    <section id="intelligence" className="relative overflow-hidden border-y border-white/10 bg-[#05070d] py-16 sm:py-24">
      {/* ambient glows + dot texture */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-10 size-96 rounded-full bg-[#0284c7]/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 bottom-0 size-96 rounded-full bg-violet-500/15 blur-3xl" />
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.12]"
        style={{ backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)', backgroundSize: '26px 26px' }}
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-sky-300">
            The intelligence inside
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Not a chatbot. A routing, grounding, safety engine.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/50 sm:text-base">
            Every message flows through a live neural pipeline — mixed-expert parameters,
            retrieval over your knowledge, and guardrails that catch what shouldn&apos;t ship.
          </p>
        </div>

        {/* main pipeline panel */}
        <Reveal className="mt-10">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-4 shadow-2xl shadow-black/40 sm:p-6">
            {/* live stats */}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-300">
                <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
                <LiveCounter base={routed} per={4} /> signals routed
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-[10.5px] font-semibold text-amber-300">
                <LiveCounter base={caught} per={1} /> guardrail catches
              </span>
              <span className="ml-auto hidden text-[10.5px] font-medium text-white/40 sm:block">
                live simulation · our routing topology
              </span>
            </div>
            <NeuralPipeline />
          </div>
        </Reveal>

        {/* mini canvases */}
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              title: 'Mixture of parameters',
              desc: 'Each query routes to the experts it needs — weighted, mixed live.',
              Canvas: ParamMixing,
              tag: 'routing',
            },
            {
              title: 'Knowledge retrieval',
              desc: 'Answers are pulled from your sources — never invented.',
              Canvas: RetrievalGraph,
              tag: 'grounding',
            },
            {
              title: 'Guardrail matrix',
              desc: 'Every candidate answer is scanned before it ships.',
              Canvas: GuardrailMatrix,
              tag: 'safety',
            },
          ].map((card, i) => (
            <Reveal key={card.title} delay={0.08 + i * 0.08}>
              <div className="group h-full overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition-colors hover:border-white/20">
                <div className="mb-2 flex items-center gap-2">
                  <span className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-sky-300">
                    {card.tag}
                  </span>
                  <span className="text-[13px] font-semibold text-white">{card.title}</span>
                </div>
                <card.Canvas />
                <p className="mt-2 text-[11.5px] leading-snug text-white/45">{card.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <p className="sr-only">
          Animated visualisation of the system: signals route through a neural pipeline with
          understanding, context fusion and guardrail layers; parameter mixture routing,
          knowledge retrieval and a guardrail decision matrix.
        </p>
      </div>
    </section>
  )
}
