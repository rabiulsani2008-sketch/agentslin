'use client'

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import {
  Bell, Bot, Check, CheckCircle2, Copy, Database, FileQuestion, FileSpreadsheet,
  FileText, FlaskConical, Globe, Home, Loader2, Maximize2, MessagesSquare, Minimize2,
  MousePointer2, Pause, Play, Rocket, Search, Send, Sparkles, Wrench,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { SectionHeading, usePrefersReducedMotion } from './shared'

/* ------------------------------------------------------------------ *
 * Product tour — a cinematic, auto-playing "promo screencast" of the
 * whole journey: describe → connect context → build → test → deploy.
 *
 * What makes it feel like a real person using the software:
 *  - A full desktop browser window replicating the actual AgentsLIN app
 *    (sidebar, topbar, real view layouts, the real logo).
 *  - REAL page changes: between chapters the cursor travels to the
 *    sidebar, clicks the next view, a route-progress bar runs, the old
 *    page slides out and the new page slides in — like an SPA routing.
 *  - A strict cursor timeline: the cursor ALWAYS arrives at a target
 *    BEFORE the click, and actions only start AFTER that click. Cursor
 *    targets are measured from the real DOM (data-tt hooks), so the
 *    pointer always lands exactly on the button it "presses".
 *  - A camera that zooms OUT for navigation and zooms IN to focus on
 *    the action — promo-video style.
 *
 * Everything is driven by one rAF clock (`elapsed` ms in the chapter);
 * each frame derives cursor + camera transforms and element states.
 * ------------------------------------------------------------------ */

/* ---------------- timeline engine ---------------- */

type CamKey = { t: number; s: number; cx: number; cy: number } // camera: zoom + focus point (0-1)
type PosKey = { t: number; x?: number; y?: number; tt?: string } // cursor waypoint — tt = measured DOM target

const clamp01 = (u: number) => Math.min(1, Math.max(0, u))
const easeIO = (u: number) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2)
const easeOut3 = (u: number) => 1 - Math.pow(1 - u, 3)

function segAt<T extends { t: number }>(keys: readonly T[], t: number): { a: T; b: T; u: number } {
  if (t <= keys[0].t) return { a: keys[0], b: keys[1] ?? keys[0], u: 0 }
  for (let i = 0; i < keys.length - 1; i++) {
    if (t >= keys[i].t && t < keys[i + 1].t) {
      const span = keys[i + 1].t - keys[i].t
      return { a: keys[i], b: keys[i + 1], u: span > 0 ? (t - keys[i].t) / span : 0 }
    }
  }
  const last = keys[keys.length - 1]
  return { a: last, b: last, u: 0 }
}

function camAt(keys: readonly CamKey[], t: number) {
  const { a, b, u } = segAt(keys, t)
  const e = easeIO(clamp01(u))
  return {
    s: a.s + (b.s - a.s) * e,
    cx: a.cx + (b.cx - a.cx) * e,
    cy: a.cy + (b.cy - a.cy) * e,
  }
}

/** Measured cursor targets (camera-space fractions), polled from the DOM. */
type Targets = Map<string, { x: number; y: number }>

function resolveKey(k: PosKey, targets: Targets): { x: number; y: number } {
  if (k.tt) {
    const hit = targets.get(k.tt)
    if (hit) return hit
  }
  return { x: k.x ?? 0.5, y: k.y ?? 0.5 }
}

function cursorAt(keys: readonly PosKey[], t: number, targets: Targets) {
  const { a, b, u } = segAt(keys, t)
  const A = resolveKey(a, targets)
  const B = resolveKey(b, targets)
  // Mice decelerate into targets — easeOut reads as a real hand.
  const e = easeOut3(clamp01(u))
  return { x: A.x + (B.x - A.x) * e, y: A.y + (B.y - A.y) * e }
}

/** Characters of `text` that have been "typed" by wall-clock time t. */
function typedChars(text: string, t: number, startMs: number, charMs: number): number {
  if (t < startMs) return 0
  return Math.min(text.length, Math.floor((t - startMs) / charMs))
}

/* ---------------- desktop shell (static, memoized) ---------------- */

const NAV_ITEMS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'build', label: 'Build', icon: Wrench },
  { id: 'context', label: 'Context', icon: Database },
  { id: 'agent', label: 'Agent', icon: Bot },
  { id: 'test', label: 'Test', icon: FlaskConical },
  { id: 'deploy', label: 'Deploy', icon: Rocket },
  { id: 'conversations', label: 'Chats', icon: MessagesSquare },
] as const

const BrowserChrome = memo(function BrowserChrome({ url }: { url: string }) {
  return (
    <div className="flex h-[7.5%] min-h-[20px] shrink-0 items-center gap-2 border-b border-gray-200 bg-gray-50/90 px-2.5 sm:px-3">
      <div className="flex gap-1.5">
        <span className="size-2 rounded-full bg-[#ff5f57]" />
        <span className="size-2 rounded-full bg-[#febc2e]" />
        <span className="size-2 rounded-full bg-[#28c840]" />
      </div>
      <div className="flex h-[68%] min-h-[14px] flex-1 items-center gap-1.5 overflow-hidden rounded-md border border-gray-200 bg-white px-2">
        <svg viewBox="0 0 24 24" className="size-2.5 shrink-0 text-emerald-500" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
        <span className="truncate text-[8px] text-gray-500 sm:text-[9.5px]">{url}</span>
      </div>
      <div className="hidden w-8 sm:block" />
    </div>
  )
})

const AppSidebar = memo(function AppSidebar({ active }: { active: string }) {
  return (
    <aside className="flex w-[13%] min-w-[30px] shrink-0 flex-col border-r border-gray-200 bg-[#fbfbfc]">
      <div className="flex h-[14%] min-h-[18px] items-center gap-1.5 px-2">
        {/* the real AgentsLIN logo */}
        <img src="/logo.png" alt="" className="size-4 shrink-0 rounded-[3px] object-cover" />
        <span className="hidden text-[8px] font-bold tracking-tight text-gray-800 sm:block sm:text-[9px]">AgentsLIN</span>
      </div>
      <nav className="mt-1 flex-1 space-y-[3px] px-1.5">
        {NAV_ITEMS.map((n) => (
          <div
            key={n.id}
            data-tt={`nav-${n.id}`}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-1.5 py-[5px] transition-colors duration-300',
              active === n.id ? 'bg-[#0284c7]/10 text-[#0284c7]' : 'text-gray-500',
            )}
          >
            <n.icon className="size-2.5 shrink-0 sm:size-3" strokeWidth={active === n.id ? 2.4 : 2} />
            <span className={cn('hidden text-[8px] sm:block sm:text-[8.5px]', active === n.id ? 'font-semibold' : '')}>{n.label}</span>
          </div>
        ))}
      </nav>
      <div className="m-1.5 flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-1.5 py-1">
        <span className="flex size-3.5 shrink-0 items-center justify-center rounded-[3px] bg-[#1428a0] text-[6px] font-bold text-white sm:text-[7px]">S</span>
        <span className="hidden min-w-0 flex-1 truncate text-[8px] font-medium text-gray-700 sm:block">Samsung BD</span>
        <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" />
      </div>
    </aside>
  )
})

const AppTopbar = memo(function AppTopbar({ title }: { title: string }) {
  return (
    <div className="flex h-[10.5%] min-h-[22px] shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-2.5 sm:px-3.5">
      <span className="text-[9.5px] font-semibold tracking-tight text-gray-800 sm:text-[11px]">{title}</span>
      <div className="ml-auto flex h-[62%] min-h-[14px] w-[18%] min-w-[54px] items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 text-gray-400">
        <Search className="size-2.5" />
        <span className="hidden text-[8px] sm:block">Search…</span>
        <span className="ml-auto hidden rounded border border-gray-200 px-1 text-[7px] leading-[11px] sm:block">⌘K</span>
      </div>
      <Bell className="size-2.5 shrink-0 text-gray-400 sm:size-3" />
      <img src="/logo.png" alt="" className="size-3.5 shrink-0 rounded-full object-cover" />
    </div>
  )
})

/* ---------------- shared small pieces for the views ---------------- */

/** Element that slides in when its time comes (CSS transition does the motion). */
function At({ on, children, className }: { on: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={cn('transition-all duration-300 ease-out', on ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0', className)}>
      {children}
    </div>
  )
}

function ProgressFill({ u, color = 'bg-[#0284c7]' }: { u: number; color?: string }) {
  return (
    <div className="h-[3px] w-full overflow-hidden rounded-full bg-gray-200">
      <div className={cn('h-full rounded-full transition-[width] duration-150', color)} style={{ width: `${Math.round(clamp01(u) * 100)}%` }} />
    </div>
  )
}

/* ---------------- Chapter 1 · Build (describe) ---------------- */

const BUILD_TEXT = 'Support agent for our Samsung store in Dhaka — phones, TVs, delivery and warranty.'

function BuildStage({ t }: { t: number }) {
  const chars = typedChars(BUILD_TEXT, t, 1700, 38)
  const typing = t >= 1700 && t < 5500
  const inputFocus = t >= 1500 && t < 5500
  const sent = t >= 5500
  const replyDone = t >= 6400
  const fields = [
    { on: t >= 6600, label: 'Business', value: 'Samsung Bangladesh' },
    { on: t >= 6900, label: 'Type', value: 'Electronics store' },
    { on: t >= 7150, label: 'Location', value: 'Dhaka, BD' },
    { on: t >= 7400, label: 'Languages', value: 'English · বাংলা' },
  ]
  return (
    <div className="flex h-full">
      {/* chat panel */}
      <div className="flex w-[60%] flex-col border-r border-gray-200 bg-white">
        <div className="flex-1 space-y-2 overflow-hidden p-2.5 sm:p-3">
          <div className="flex gap-1.5">
            <img src="/logo.png" alt="" className="size-4 shrink-0 rounded-full object-cover" />
            <div className="max-w-[86%] rounded-lg rounded-bl-sm border border-gray-200 bg-white px-2 py-1.5 text-[8px] leading-snug text-gray-700 shadow-sm sm:text-[9.5px]">
              Hi! I&apos;ll set up a support agent for your business. What should it handle?
            </div>
          </div>
          {/* sent user bubble */}
          <At on={sent} className="flex justify-end">
            <div className="max-w-[86%] rounded-lg rounded-br-sm bg-[#0284c7] px-2 py-1.5 text-[8px] leading-snug text-white shadow-sm sm:text-[9.5px]">
              {BUILD_TEXT}
            </div>
          </At>
          {/* assistant reply */}
          {!replyDone && sent && (
            <div className="flex items-center gap-1.5 pl-6">
              <span className="text-[7.5px] text-gray-400">Lin is typing</span>
              <span className="flex gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="typing-dot size-1 rounded-full bg-gray-400" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </span>
            </div>
          )}
          <At on={replyDone}>
            <div className="flex gap-1.5">
              <img src="/logo.png" alt="" className="size-4 shrink-0 rounded-full object-cover" />
              <div className="max-w-[86%] rounded-lg rounded-bl-sm border border-gray-200 bg-white px-2 py-1.5 text-[8px] leading-snug text-gray-700 shadow-sm sm:text-[9.5px]">
                Got it — I&apos;ve drafted your business profile. Check it on the right.
              </div>
            </div>
          </At>
        </div>
        {/* input */}
        <div className={cn('flex items-center gap-1.5 border-t border-gray-100 bg-white p-2 transition-shadow', inputFocus && 'ring-1 ring-[#0284c7]/40 rounded-t-none')}>
          <div data-tt="build-input" className={cn('flex h-6 min-w-0 flex-1 items-center rounded-md border bg-[#fafafa] px-2 transition-colors sm:h-7', inputFocus ? 'border-[#0284c7]/50 bg-white' : 'border-gray-200')}>
            <span className="block truncate text-[8px] text-gray-800 sm:text-[9.5px]">
              {typing || sent ? BUILD_TEXT.slice(0, sent ? BUILD_TEXT.length : chars) : <span className="text-gray-400">Describe your business…</span>}
            </span>
            {typing && <span className="ml-px h-2.5 w-[1.5px] shrink-0 animate-pulse rounded-full bg-[#0284c7]" />}
          </div>
          <span data-tt="build-send" className={cn('flex size-5 shrink-0 items-center justify-center rounded-md transition-all sm:size-6', sent ? 'bg-[#0284c7] text-white shadow-sm' : 'bg-gray-100 text-gray-300')}>
            <Send className="size-2.5" />
          </span>
        </div>
      </div>
      {/* discovered profile panel */}
      <div className="flex w-[40%] flex-col bg-[#f6f7f9] p-2.5 sm:p-3">
        <div className="mb-2 flex items-center gap-1.5">
          <Database className="size-2.5 text-[#0284c7]" />
          <span className="text-[8.5px] font-semibold text-gray-700 sm:text-[10px]">Business profile</span>
          <At on={t >= 7650} className="ml-auto">
            <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[7px] font-bold text-emerald-600 sm:text-[7.5px]">
              <CheckCircle2 className="size-2" /> COMPLETE
            </span>
          </At>
        </div>
        <div className="space-y-1.5">
          {fields.map((f) => (
            <At key={f.label} on={f.on}>
              <div className="rounded-md border border-gray-200 bg-white px-2 py-1.5 shadow-sm">
                <div className="text-[6.5px] font-medium uppercase tracking-wider text-gray-400 sm:text-[7px]">{f.label}</div>
                <div className="text-[8px] font-semibold text-gray-800 sm:text-[9.5px]">{f.value}</div>
              </div>
            </At>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------------- Chapter 2 · Connect (context) ---------------- */

const CONTEXT_FILES = [
  { icon: FileSpreadsheet, name: 'Catalog.csv', meta: '128 devices', tint: 'bg-emerald-500/10 text-emerald-600' },
  { icon: FileText, name: 'Policy.pdf', meta: 'Warranty · refunds', tint: 'bg-amber-500/15 text-amber-600' },
  { icon: FileQuestion, name: 'FAQ.md', meta: '36 answers', tint: 'bg-[#0284c7]/10 text-[#0284c7]' },
  { icon: Globe, name: 'Website', meta: 'samsungbd.example', tint: 'bg-violet-500/10 text-violet-600' },
]
const CONTEXT_STARTS = [3500, 4250, 5000, 5750]

function ContextStage({ t }: { t: number }) {
  const popoverOpen = t >= 1500 && t < 3350
  const filesChosen = t >= 3300
  return (
    <div className="relative flex h-full flex-col bg-[#f6f7f9]">
      {/* header row */}
      <div className="flex items-center gap-2 p-2.5 sm:p-3">
        <div>
          <div className="text-[9px] font-semibold text-gray-800 sm:text-[11px]">Context sources</div>
          <div className="text-[7px] text-gray-400 sm:text-[8.5px]">Everything your agent may talk about</div>
        </div>
        <span data-tt="ctx-add" className="ml-auto flex items-center gap-1 rounded-lg bg-[#0284c7] px-2.5 py-1.5 text-[8px] font-semibold text-white shadow-sm transition-all sm:text-[9.5px]">
          <span className="hidden sm:inline">+</span> Add source
        </span>
      </div>
      {/* source rows */}
      <div className="flex-1 space-y-1.5 overflow-hidden px-2.5 pb-2 sm:px-3">
        {CONTEXT_FILES.map((f, i) => {
          const start = CONTEXT_STARTS[i]
          const on = t >= start
          const done = t >= start + 700
          return (
            <At key={f.name} on={on} className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-2 py-1.5 shadow-sm">
              <span className={cn('flex size-4 shrink-0 items-center justify-center rounded-md sm:size-5', f.tint)}>
                <f.icon className="size-2.5 sm:size-3" />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[8px] font-semibold text-gray-800 sm:text-[9.5px]">{f.name}</span>
                <span className="block text-[6.5px] text-gray-400 sm:text-[7.5px]">{f.meta}</span>
              </span>
              <span className="w-[13%] min-w-[26px]">
                <ProgressFill u={done ? 1 : (t - start) / 700} color="bg-emerald-400" />
              </span>
              <CheckCircle2 className={cn('size-2.5 shrink-0 transition-all duration-300 sm:size-3.5', done ? 'scale-100 text-emerald-500 opacity-100' : 'scale-50 text-gray-200 opacity-0')} />
            </At>
          )
        })}
        <At on={t >= 6900} className="flex items-center gap-1.5 pl-1 pt-0.5">
          <Database className="size-2.5 text-emerald-600" />
          <span className="text-[7.5px] font-semibold text-emerald-600 sm:text-[9px]">4 sources · 1,240 items synced — answers stay grounded</span>
        </At>
      </div>
      {/* Add source popover */}
      <At on={popoverOpen} className="absolute right-3 top-[13%] z-10 w-[38%] min-w-[150px] rounded-xl border border-gray-200 bg-white p-1.5 shadow-2xl">
        <div className="px-1.5 pb-1 text-[6.5px] font-semibold uppercase tracking-wider text-gray-400">Add context</div>
        {[
          { icon: FileSpreadsheet, label: 'Upload files', hint: 'csv · pdf · md' },
          { icon: Globe, label: 'Connect website', hint: 'crawl pages' },
          { icon: Database, label: 'Paste knowledge', hint: 'free text' },
        ].map((o, i) => (
          <div
            key={o.label}
            data-tt={i === 0 ? 'ctx-upload' : undefined}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-1.5 py-1.5 transition-colors duration-200',
              i === 0 && t >= 3150 && t < 3350 ? 'bg-[#0284c7]/10' : '',
            )}
          >
            <o.icon className="size-2.5 shrink-0 text-[#0284c7]" />
            <span className="text-[8px] font-medium text-gray-700 sm:text-[9px]">{o.label}</span>
            <span className="ml-auto text-[6.5px] text-gray-400">{o.hint}</span>
          </div>
        ))}
      </At>
      {filesChosen && <div className="pointer-events-none absolute inset-0" />}
    </div>
  )
}

/* ---------------- Chapter 3 · Agent (build) ---------------- */

function AgentStage({ t }: { t: number }) {
  const generating = t >= 1550
  const ready = t >= 6200
  const progress = generating ? Math.min(1, (t - 1700) / 4000) : 0
  const status =
    ready ? null
    : t >= 5000 ? 'Tuning tone & style…'
    : t >= 3600 ? 'Writing guardrails…'
    : t >= 2200 ? 'Reading your context…'
    : null
  const chips = [
    { on: t >= 6450, label: 'Knows all devices' },
    { on: t >= 6650, label: 'Escalates refunds' },
    { on: t >= 6850, label: 'Never invents' },
  ]
  return (
    <div className="flex h-full items-center justify-center bg-[#f6f7f9] p-3">
      <div className="w-[46%] min-w-[150px] rounded-xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4">
        {/* avatar — the real logo */}
        <div className="flex items-center gap-2.5">
          <span className="relative flex size-8 items-center justify-center rounded-xl shadow-md sm:size-10">
            <img src="/logo.png" alt="" className="size-8 rounded-xl object-cover sm:size-10" />
            <At on={ready} className="absolute -right-1 -top-1">
              <span className="flex size-3.5 items-center justify-center rounded-full bg-emerald-500 text-white shadow">
                <Check className="size-2" />
              </span>
            </At>
          </span>
          <div className="min-w-0">
            <div className="truncate text-[9.5px] font-bold text-gray-800 sm:text-[11.5px]">
              {ready ? 'Lin — Samsung Assistant' : 'New agent'}
            </div>
            <div className={cn('text-[7.5px] font-medium sm:text-[8.5px]', ready ? 'text-emerald-600' : 'text-gray-400')}>
              {ready ? 'Ready to test' : 'Draft'}
            </div>
          </div>
        </div>
        {/* progress / status */}
        <div className="mt-3 space-y-1.5">
          {generating && !ready && (
            <>
              <ProgressFill u={progress} />
              <div className="flex items-center gap-1.5 text-[7.5px] text-gray-400 sm:text-[8.5px]">
                <Loader2 className="size-2.5 animate-spin text-[#0284c7]" />
                {status ?? 'Starting…'}
              </div>
            </>
          )}
          {ready && (
            <div className="flex flex-wrap gap-1">
              {chips.map((c) => (
                <At key={c.label} on={c.on}>
                  <span className="rounded-full border border-gray-200 bg-[#fbfbfc] px-1.5 py-0.5 text-[7px] font-medium text-gray-600 sm:text-[7.5px]">{c.label}</span>
                </At>
              ))}
            </div>
          )}
        </div>
        {/* generate button */}
        <div className="mt-3 flex justify-end">
          <span
            data-tt="agent-gen"
            className={cn(
              'flex items-center gap-1 rounded-lg px-3 py-1.5 text-[8px] font-semibold shadow-sm transition-all duration-300 sm:text-[9.5px]',
              generating && !ready ? 'bg-gray-100 text-gray-400' : ready ? 'bg-emerald-500/15 text-emerald-600' : 'bg-[#0284c7] text-white hover:shadow-md',
            )}
          >
            {generating && !ready ? (
              <><Loader2 className="size-2.5 animate-spin" /> Generating…</>
            ) : ready ? (
              <><CheckCircle2 className="size-2.5" /> Agent ready</>
            ) : (
              <><Sparkles className="size-2.5" /> Generate agent</>
            )}
          </span>
        </div>
      </div>
    </div>
  )
}

/* ---------------- Chapter 4 · Test ---------------- */

const TEST_Q = 'Is the Galaxy S24 Ultra in stock?'
const TEST_A = 'Yes — it\u2019s in stock at BDT 164,999 with the official 1-year warranty.'

function TestStage({ t }: { t: number }) {
  const chars = typedChars(TEST_Q, t, 1700, 36)
  const typing = t >= 1700 && t < 4200
  const inputFocus = t >= 1500 && t < 4200
  const sent = t >= 4200
  const replyStart = 5300
  const replyChars = typedChars(TEST_A, t, replyStart, 18)
  const replyDone = t >= replyStart + TEST_A.length * 18
  const checks = [
    { on: t >= 6800, q: 'Galaxy S24 Ultra in stock?' },
    { on: t >= 7200, q: 'Delivery time to Chattogram?' },
    { on: t >= 7400, q: 'Refund policy?' },
  ]
  return (
    <div className="flex h-full">
      {/* chat test panel */}
      <div className="flex w-[56%] flex-col border-r border-gray-200 bg-white">
        <div className="flex-1 space-y-2 overflow-hidden p-2.5 sm:p-3">
          <div className="flex justify-end">
            <At on={sent}>
              <div className="max-w-[88%] rounded-lg rounded-br-sm bg-[#0284c7] px-2 py-1.5 text-[8px] leading-snug text-white shadow-sm sm:text-[9.5px]">
                {TEST_Q}
              </div>
            </At>
          </div>
          {sent && !replyDone && (
            <div className="flex items-center gap-1.5 pl-5">
              <span className="text-[7.5px] text-gray-400">Lin is typing</span>
              <span className="flex gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="typing-dot size-1 rounded-full bg-gray-400" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </span>
            </div>
          )}
          {replyChars > 0 && (
            <div className="flex gap-1.5">
              <img src="/logo.png" alt="" className="size-4 shrink-0 rounded-full object-cover" />
              <div className="max-w-[86%] rounded-lg rounded-bl-sm border border-gray-200 bg-white px-2 py-1.5 text-[8px] leading-snug text-gray-800 shadow-sm sm:text-[9.5px]">
                {TEST_A.slice(0, replyChars)}
                {!replyDone && <span className="ml-px inline-block h-2.5 w-[1.5px] animate-pulse rounded-full bg-[#0284c7] align-middle" />}
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5 border-t border-gray-100 bg-white p-2">
          <div data-tt="test-input" className={cn('flex h-6 min-w-0 flex-1 items-center rounded-md border bg-[#fafafa] px-2 transition-colors sm:h-7', inputFocus ? 'border-[#0284c7]/50 bg-white' : 'border-gray-200')}>
            <span className="block truncate text-[8px] text-gray-800 sm:text-[9.5px]">
              {typing || sent ? TEST_Q.slice(0, sent ? TEST_Q.length : chars) : <span className="text-gray-400">Ask a test question…</span>}
            </span>
            {typing && <span className="ml-px h-2.5 w-[1.5px] shrink-0 animate-pulse rounded-full bg-[#0284c7]" />}
          </div>
          <span data-tt="test-send" className={cn('flex size-5 shrink-0 items-center justify-center rounded-md transition-all sm:size-6', sent ? 'bg-[#0284c7] text-white shadow-sm' : 'bg-gray-100 text-gray-300')}>
            <Send className="size-2.5" />
          </span>
        </div>
      </div>
      {/* verdict checklist */}
      <div className="flex w-[44%] flex-col bg-[#f6f7f9] p-2.5 sm:p-3">
        <div className="mb-2 flex items-center gap-1.5">
          <FlaskConical className="size-2.5 text-[#0284c7]" />
          <span className="text-[8.5px] font-semibold text-gray-700 sm:text-[10px]">Rehearsal checks</span>
        </div>
        <div className="space-y-1.5">
          {checks.map((c, i) => (
            <div key={c.q} className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-2 py-1.5 shadow-sm">
              <span className="text-[7.5px] text-gray-500 sm:text-[9px]">{i + 1}. {c.q}</span>
              <span className={cn('ml-auto flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[6.5px] font-bold transition-all duration-300 sm:text-[7.5px]', c.on ? 'bg-emerald-500/15 text-emerald-600' : 'bg-gray-100 text-gray-300')}>
                {c.on ? <CheckCircle2 className="size-2" /> : <Loader2 className="size-2 animate-spin" />}
                {c.on ? 'PASS' : '…'}
              </span>
            </div>
          ))}
        </div>
        <At on={t >= 7800} className="mt-auto pb-0.5">
          <div className="flex items-center gap-1.5 text-[7.5px] font-semibold text-emerald-600 sm:text-[9px]">
            <CheckCircle2 className="size-2.5" /> All checks passed — safe to publish
          </div>
        </At>
      </div>
    </div>
  )
}

/* ---------------- Chapter 5 · Deploy ---------------- */

function DeployStage({ t }: { t: number }) {
  const building = t >= 1550 && t < 2400
  const live = t >= 2400
  const copied = t >= 3100
  const siteMode = t >= 3400 // crossfade to the customer's website
  const siteIn = Math.min(1, Math.max(0, (t - 3400) / 500))
  const widgetOpen = t >= 4900
  const wUser = t >= 5300
  const wReply = t >= 5700
  return (
    <div className="relative h-full">
      {/* app view (fades out) */}
      <div className="absolute inset-0 transition-opacity duration-500" style={{ opacity: 1 - siteIn }}>
        <div className="flex h-full items-center justify-center gap-3 bg-[#f6f7f9] p-3">
          {/* publish card */}
          <div className="flex w-[40%] min-w-[140px] flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
            <div className="flex items-center gap-2">
              <Rocket className="size-3 text-[#0284c7]" />
              <span className="text-[9px] font-semibold text-gray-800 sm:text-[10.5px]">Publish widget</span>
              <span
                className={cn(
                  'ml-auto flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[6.5px] font-bold transition-all duration-300 sm:text-[7.5px]',
                  live ? 'bg-emerald-500/15 text-emerald-600' : building ? 'bg-amber-400/15 text-amber-600' : 'bg-gray-100 text-gray-400',
                )}
              >
                {building && <Loader2 className="size-2 animate-spin" />}
                {live && <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />}
                {live ? 'LIVE' : building ? 'BUILDING' : 'DRAFT'}
              </span>
            </div>
            <div data-tt="dep-pub" className={cn('flex items-center justify-center rounded-lg px-3 py-1.5 text-[8px] font-semibold transition-all duration-300 sm:text-[9.5px]', live ? 'bg-emerald-500/10 text-emerald-600' : building ? 'bg-gray-100 text-gray-400' : 'bg-[#0284c7] text-white shadow-sm')}>
              {live ? <><CheckCircle2 className="size-2.5" /> Widget is live</> : building ? <><Loader2 className="size-2.5 animate-spin" /> Publishing…</> : <><Rocket className="size-2.5" /> Publish to website</>}
            </div>
          </div>
          {/* snippet card */}
          <div className="w-[44%] min-w-[150px] rounded-xl border border-gray-200 bg-gray-900 p-2.5 shadow-md">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[6.5px] font-semibold uppercase tracking-wider text-gray-500">Paste before &lt;/body&gt;</span>
              <span data-tt="dep-copy" className={cn('flex items-center gap-1 rounded px-1.5 py-0.5 text-[6.5px] font-bold transition-all duration-300', copied ? 'bg-emerald-500/20 text-emerald-400 opacity-100' : 'bg-white/10 text-gray-300 opacity-70')}>
                <Copy className="size-2" /> {copied ? 'COPIED' : 'COPY'}
              </span>
            </div>
            <div className="font-mono text-[7px] leading-relaxed text-gray-300 sm:text-[8px]">
              <span className="text-pink-400">&lt;script</span> <span className="text-sky-300">src=</span><span className="text-amber-300">&quot;…/widget.js&quot;</span>
              <br />
              <span className="text-sky-300">data-key</span>=<span className="text-amber-300">&quot;{live ? 'pk_live_sb3f…9x2q' : 'pk_live_…'}&quot;</span>
              <span className="text-pink-400">&gt;&lt;/script&gt;</span>
            </div>
          </div>
        </div>
      </div>

      {/* customer website (fades in) */}
      <div className="absolute inset-0 overflow-hidden transition-opacity duration-500" style={{ opacity: siteIn }}>
        <div className="flex h-full flex-col bg-white">
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-1.5">
            <span className="text-[8px] font-bold tracking-wider text-[#1428a0] sm:text-[9.5px]">SAMSUNG BD</span>
            <span className="hidden gap-2 text-[7px] text-gray-400 sm:flex sm:text-[8px]"><span>Galaxy</span><span>TVs</span><span>Audio</span></span>
            <span className="ml-auto h-1.5 w-10 rounded bg-gray-100" />
          </div>
          <div className="flex flex-1 flex-col items-center justify-center gap-1 px-4">
            <div className="h-2 w-[28%] rounded bg-gray-200" />
            <div className="h-1.5 w-[18%] rounded bg-gray-100" />
            <div className="mt-3 grid w-full max-w-[80%] grid-cols-3 gap-1.5">
              {['#eef3f8', '#f5f1ec', '#eef2f0'].map((c) => (
                <div key={c} className="h-8 rounded-md sm:h-10" style={{ background: c }} />
              ))}
            </div>
          </div>
          {/* live widget */}
          <div className="absolute bottom-[8%] right-[4%] flex w-[46%] max-w-[230px] justify-end">
            {widgetOpen ? (
              <div className="animate-fade-in-up overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl">
                <div className="flex items-center gap-1.5 bg-[#0284c7] px-2 py-1.5 text-white">
                  <img src="/logo.png" alt="" className="size-4 rounded-md object-cover" />
                  <span className="text-[8px] font-bold">Samsung Support</span>
                  <span className="ml-auto flex items-center gap-1 text-[6px]">
                    <span className="size-1 rounded-full bg-emerald-300" /> Online
                  </span>
                </div>
                <div className="space-y-1.5 p-2">
                  <At on={wUser} className="flex justify-end">
                    <span className="w-[80%] rounded-lg rounded-br-sm bg-[#0284c7] px-2 py-1 text-[7.5px] leading-snug text-white">Do you ship outside Dhaka?</span>
                  </At>
                  <At on={wReply} className="flex">
                    <span className="w-[85%] rounded-lg rounded-bl-sm border border-gray-100 bg-white px-2 py-1 text-[7.5px] leading-snug text-gray-800">Yes — nationwide in 2–5 days, free above BDT 50,000.</span>
                  </At>
                </div>
              </div>
            ) : (
              <span data-tt="dep-launch" className="flex size-8 items-center justify-center rounded-full bg-[#0284c7] shadow-lg transition-transform duration-300">
                <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="#fff" strokeWidth="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
              </span>
            )}
          </div>
          {/* LIVE badge */}
          <At on={t >= 6100} className="absolute left-2.5 top-9">
            <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[7px] font-bold text-emerald-600">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" /> LIVE ON YOUR SITE
            </span>
          </At>
        </div>
      </div>
    </div>
  )
}

/* ---------------- chapter definitions ---------------- */

interface TourChapter {
  id: string
  n: string
  chip: string
  title: string
  sub: string
  url: string
  topbar: string
  nav: string
  /** content duration (after the navigation phase) */
  ms: number
  cam: readonly CamKey[]
  cursor: readonly PosKey[]
  clicks: readonly number[]
  View: (p: { t: number }) => ReactNode
}

const CHAPTERS: readonly TourChapter[] = [
  {
    id: 'build', n: '01', chip: 'Describe', title: 'Describe your business', topbar: 'Agent builder',
    sub: 'A few sentences become a structured profile.',
    url: 'app.agentslin.app/build', ms: 8200, nav: 'build',
    cam: [{ t: 0, s: 1, cx: 0.5, cy: 0.5 }, { t: 1800, s: 1.04, cx: 0.5, cy: 0.55 }, { t: 6600, s: 1.04, cx: 0.5, cy: 0.55 }, { t: 8000, s: 1, cx: 0.5, cy: 0.5 }],
    cursor: [
      { t: 0, tt: 'build-input' },
      { t: 4900, tt: 'build-input' },
      { t: 5350, tt: 'build-send' },
    ],
    clicks: [1480, 5380],
    View: BuildStage,
  },
  {
    id: 'context', n: '02', chip: 'Connect', title: 'Connect your context', topbar: 'Context sources',
    sub: 'Catalog, policies, FAQs — everything it may say.',
    url: 'app.agentslin.app/context', ms: 8200, nav: 'context',
    cam: [{ t: 0, s: 1, cx: 0.5, cy: 0.5 }, { t: 1600, s: 1.03, cx: 0.55, cy: 0.5 }, { t: 6400, s: 1.03, cx: 0.55, cy: 0.5 }, { t: 8000, s: 1, cx: 0.5, cy: 0.5 }],
    cursor: [
      { t: 0, tt: 'ctx-add' },
      { t: 2800, tt: 'ctx-add' },
      { t: 3250, tt: 'ctx-upload' },
    ],
    clicks: [1400, 3300],
    View: ContextStage,
  },
  {
    id: 'agent', n: '03', chip: 'Build', title: 'AI builds your agent', topbar: 'Your agent',
    sub: 'Guardrails, tone and rules generated for you.',
    url: 'app.agentslin.app/agent', ms: 8000, nav: 'agent',
    cam: [{ t: 0, s: 1, cx: 0.5, cy: 0.5 }, { t: 1800, s: 1.03, cx: 0.5, cy: 0.5 }, { t: 6800, s: 1.03, cx: 0.5, cy: 0.5 }, { t: 7800, s: 1, cx: 0.5, cy: 0.5 }],
    cursor: [
      { t: 0, tt: 'agent-gen' },
      { t: 2600, tt: 'agent-gen' },
      { t: 3600, x: 0.72, y: 0.24 },
    ],
    clicks: [1480],
    View: AgentStage,
  },
  {
    id: 'test', n: '04', chip: 'Test', title: 'Test before it talks to anyone', topbar: 'Test & verify',
    sub: 'Rehearse real questions with pass / fail verdicts.',
    url: 'app.agentslin.app/test', ms: 8600, nav: 'test',
    cam: [{ t: 0, s: 1, cx: 0.5, cy: 0.5 }, { t: 1800, s: 1.03, cx: 0.46, cy: 0.55 }, { t: 6000, s: 1.04, cx: 0.55, cy: 0.5 }, { t: 8200, s: 1.04, cx: 0.55, cy: 0.5 }, { t: 8400, s: 1, cx: 0.5, cy: 0.5 }],
    cursor: [
      { t: 0, tt: 'test-input' },
      { t: 3500, tt: 'test-input' },
      { t: 4100, tt: 'test-send' },
    ],
    clicks: [1480, 4150],
    View: TestStage,
  },
  {
    id: 'deploy', n: '05', chip: 'Deploy', title: 'Deploy to your website', topbar: 'Deploy widget',
    sub: 'One script tag — live on your site in minutes.',
    url: 'app.agentslin.app/deploy', ms: 9000, nav: 'deploy',
    cam: [{ t: 0, s: 1, cx: 0.5, cy: 0.5 }, { t: 1500, s: 1.03, cx: 0.5, cy: 0.55 }, { t: 3300, s: 1, cx: 0.5, cy: 0.5 }, { t: 4200, s: 1.03, cx: 0.6, cy: 0.6 }, { t: 7800, s: 1.03, cx: 0.6, cy: 0.6 }, { t: 8800, s: 1, cx: 0.5, cy: 0.5 }],
    cursor: [
      { t: 0, tt: 'dep-pub' },
      { t: 2700, tt: 'dep-pub' },
      { t: 2950, tt: 'dep-copy' },
      { t: 4250, tt: 'dep-copy' },
      { t: 4700, tt: 'dep-launch' },
    ],
    clicks: [1400, 3000, 4750],
    View: DeployStage,
  },
] as const

/* Navigation phase timeline (shared by every chapter change):
 *  0 –  800ms  cursor travels to the sidebar item of the next view
 *    850ms     CLICK — route starts: URL swaps, sidebar highlights, progress bar runs
 * 1050 – 1430ms old page slides out, new page slides in (like an SPA)
 *    1500ms    the chapter's own content timeline begins
 */
const NAV_MS = 1500
const NAV_ARRIVE = 800
const NAV_CLICK = 850
const NAV_OUT = 1050
const NAV_IN = 1120

const TOTAL_MS = CHAPTERS.reduce((s, c) => s + c.ms + NAV_MS, 0)

/* ---------------- cursor ---------------- */

function TourCursor({ pos, dip, ripple }: { pos: { x: number; y: number }; dip: boolean; ripple: number | null }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-40 transition-transform duration-150 ease-out"
      style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, transform: `translate(-6%, -4%) scale(${dip ? 0.78 : 1})` }}
    >
      {ripple !== null && (
        <span
          className="absolute left-0 top-0 rounded-full bg-[#0284c7]/25"
          style={{
            width: 34,
            height: 34,
            transform: `translate(-50%, -50%) scale(${0.4 + ripple * 1.5})`,
            opacity: 0.65 * (1 - ripple),
          }}
        />
      )}
      <MousePointer2 className="relative size-[18px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] sm:size-5" style={{ color: '#0a0a0a', fill: '#ffffff' }} />
    </div>
  )
}

/* ---------------- the tour player ---------------- */

export function ProductTour() {
  const reduced = usePrefersReducedMotion()
  const [playing, setPlaying] = useState(true)
  const [idx, setIdx] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  /** Once a chapter change has happened (even the wrap-around back to
   *  chapter 1), every chapter begins with a real sidebar navigation. */
  const [navigated, setNavigated] = useState(false)
  const rafRef = useRef<number | null>(null)
  const lastRef = useRef<number>(0)
  const cameraRef = useRef<HTMLDivElement>(null)
  /** Measured cursor targets (accumulated by the polling effect, published to state for render). */
  const [targets, setTargets] = useState<Targets>(() => new Map())
  const targetsRef = useRef<Targets>(new Map())
  const elapsedRef = useRef(0)

  const chapter = CHAPTERS[idx]
  // The very first play of chapter 1 has no navigation phase — it starts
  // straight on the Build page (fresh page load). Every later chapter (and
  // the wrap-around back to chapter 1) begins with a real sidebar click.
  const hasNavPhase = navigated || idx !== 0
  const chapterTotal = chapter.ms + (hasNavPhase ? NAV_MS : 0)

  /* ---- measure cursor targets from the live DOM (kills mismatches) ----
   * useLayoutEffect runs synchronously after DOM mutation but BEFORE the
   * browser paints — so the very first painted frame already has correct
   * cursor targets. This eliminates the 350ms "cursor sitting at center"
   * startup lag the polling-only approach caused.
   */
  const measureNow = useCallback(() => {
    const cam = cameraRef.current
    if (!cam) return
    const camRect = cam.getBoundingClientRect()
    if (camRect.width < 4 || camRect.height < 4) return
    const e = elapsedRef.current
    const inTransition = e > NAV_CLICK - 60 && e < NAV_MS + 500
    cam.querySelectorAll<HTMLElement>('[data-tt]').forEach((el) => {
      const tt = el.dataset.tt
      if (!tt) return
      if (inTransition && !el.closest('aside')) return
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) return
      targetsRef.current.set(tt, {
        x: (r.left + r.width / 2 - camRect.left) / camRect.width,
        y: (r.top + r.height / 2 - camRect.top) / camRect.height,
      })
    })
    setTargets(new Map(targetsRef.current))
  }, [])

  // First paint: measure synchronously so the cursor starts on its target.
  useLayoutEffect(() => {
    measureNow()
    // Best-effort second pass after layout settles (fonts/images shift).
    const id = window.setTimeout(measureNow, 60)
    return () => window.clearTimeout(id)
  }, [measureNow])

  // Also re-measure whenever the chapter changes (different targets exist).
  useLayoutEffect(() => {
    measureNow()
    const id = window.setTimeout(measureNow, 120)
    return () => window.clearTimeout(id)
  }, [idx, measureNow])

  useEffect(() => {
    const measure = () => measureNow()
    measure()
    const id = window.setInterval(measure, 350)
    window.addEventListener('resize', measure)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('resize', measure)
    }
  }, [measureNow])

  useEffect(() => {
    if (reduced) return
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
      return
    }
    lastRef.current = performance.now()
    const tick = (now: number) => {
      const dt = now - lastRef.current
      lastRef.current = now
      let next = elapsedRef.current + dt
      if (next >= chapterTotal) {
        setNavigated(true)
        setIdx((i) => (i + 1) % CHAPTERS.length)
        next = 0
      }
      elapsedRef.current = next
      setElapsed(next)
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [playing, reduced, chapterTotal])

  const jumpTo = (i: number) => {
    setNavigated(true)
    elapsedRef.current = 0
    setIdx(i)
    setElapsed(0)
    setPlaying(true)
  }

  /* ---- fullscreen: the whole player card fills the screen, captions hidden ---- */
  const [isFs, setIsFs] = useState(false)
  const playerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onFs = () => {
      setIsFs(!!document.fullscreenElement)
      // Layout changed radically — re-measure cursor targets after the switch.
      window.setTimeout(measureNow, 80)
      window.setTimeout(measureNow, 300)
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [measureNow])
  const toggleFullscreen = () => {
    const el = playerRef.current
    if (!el) return
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    } else {
      void el.requestFullscreen().catch(() => {})
    }
  }

  // Reduced motion: chapter shown in its finished state, no nav phase.
  const total = reduced ? chapter.ms : elapsed
  const inNav = !reduced && hasNavPhase && total < NAV_MS
  const navClicked = total >= NAV_CLICK
  // content time inside the chapter (starts when the new page has landed)
  const ct = reduced
    ? chapter.ms
    : inNav
      ? 0
      : Math.max(0, total - (hasNavPhase ? NAV_MS : 0))

  const prevChapter = CHAPTERS[(idx - 1 + CHAPTERS.length) % CHAPTERS.length]
  const showPrev = inNav || (hasNavPhase && !reduced && total < NAV_MS)

  /* ---- camera + cursor ---- */
  let cam = { s: 1, cx: 0.5, cy: 0.5 }
  let pos = { x: 0.5, y: 0.5 }
  let dip = false
  let ripple: number | null = null
  const clickTimes: number[] = []

  if (reduced) {
    cam = camAt(chapter.cam, chapter.ms)
  } else if (inNav) {
    cam = { s: 1, cx: 0.5, cy: 0.5 } // full desktop view while navigating
    const navTarget = resolveKey({ t: 0, tt: `nav-${chapter.nav}` }, targets)
    const handoff = resolveKey(chapter.cursor[0], targets)
    const prevExit = resolveKey(prevChapter.cursor[prevChapter.cursor.length - 1], targets)
    if (total < NAV_ARRIVE) {
      const u = easeOut3(clamp01(total / NAV_ARRIVE))
      pos = { x: prevExit.x + (navTarget.x - prevExit.x) * u, y: prevExit.y + (navTarget.y - prevExit.y) * u }
    } else {
      // After the click, drift towards where the chapter's first action is.
      const u = easeOut3(clamp01((total - NAV_ARRIVE) / (NAV_MS - NAV_ARRIVE)))
      pos = { x: navTarget.x + (handoff.x - navTarget.x) * u, y: navTarget.y + (handoff.y - navTarget.y) * u }
    }
    clickTimes.push(NAV_CLICK)
  } else {
    cam = camAt(chapter.cam, ct)
    pos = cursorAt(chapter.cursor, ct, targets)
    for (const c of chapter.clicks) clickTimes.push(hasNavPhase ? NAV_MS + c : c)
  }

  dip = clickTimes.some((c) => Math.abs(total - c) < 120)
  ripple = clickTimes
    .map((c) => (total - c) / 460)
    .filter((d) => d >= 0 && d <= 1)
    .sort((a, b) => a - b)[0] ?? null

  /* ---- page transition drivers ---- */
  // 0 = fully visible, 1 = gone. The outgoing page stays put until the click,
  // then slides left + fades while the new page slides in from the right.
  const outU = reduced || !showPrev ? 1 : clamp01((total - NAV_OUT) / 380)
  const inU = reduced
    ? 1
    : inNav
      ? 0
      : hasNavPhase
        ? clamp01((total - NAV_IN) / 420)
        : 1
  const loadU = clamp01((total - NAV_CLICK) / (NAV_MS - NAV_CLICK))

  // Sidebar active item + URL swap exactly at the click, like a real SPA.
  const activeNav = inNav && !navClicked ? prevChapter.nav : chapter.nav
  const showUrl = inNav && !navClicked ? prevChapter.url : chapter.url
  const showTopbar = inNav && !navClicked ? prevChapter.topbar : chapter.topbar

  const pct = Math.min(100, (total / chapterTotal) * 100)
  const totalSec = Math.round(TOTAL_MS / 1000)

  return (
    <section id="tour" className="scroll-mt-24 border-y border-[#e8e8e8] bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading
          align="center"
          eyebrow="Product tour"
          title="See the whole journey, start to live."
          sub={`A ${totalSec}-second walkthrough of building and shipping an agent — describe, connect, build, test, deploy.`}
        />

        {/* Player frame */}
        <div className="relative mx-auto mt-10 max-w-4xl">
          <div
            aria-hidden="true"
            className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-[#0284c7]/10 via-transparent to-violet-500/10 blur-2xl"
          />
          <div
            ref={playerRef}
            className={cn(
              'overflow-hidden bg-white shadow-2xl',
              isFs
                ? 'flex h-screen flex-col rounded-none border-0'
                : 'rounded-2xl border border-[#e0e0e0] shadow-black/[0.08]',
            )}
          >
            {/* Player chrome */}
            <div className="flex shrink-0 items-center gap-3 border-b border-gray-100 bg-gray-50/80 px-3.5 py-2.5">
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-400 sm:block">AgentsLIN tour</span>
              <span className="rounded-full bg-[#0284c7]/[0.08] px-2 py-0.5 text-[10px] font-semibold text-[#0284c7]">
                Step {idx + 1}/{CHAPTERS.length} · {chapter.chip}
              </span>
              <span className="ml-auto hidden text-[10px] text-gray-400 md:block">{chapter.url}</span>
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFs ? 'Exit fullscreen' : 'Show video fullscreen'}
                title={isFs ? 'Exit fullscreen (Esc)' : 'Fullscreen — no captions'}
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#111] text-white transition hover:scale-105 active:scale-95"
              >
                {isFs ? <Minimize2 className="size-3" /> : <Maximize2 className="size-3" />}
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'Pause tour' : 'Play tour'}
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#111] text-white transition hover:scale-105 active:scale-95"
              >
                {playing ? <Pause className="size-3" /> : <Play className="ml-0.5 size-3" />}
              </button>
            </div>

            {/* Stage — a full desktop window the camera moves over.
                In fullscreen it grows to fill the screen (no fixed aspect). */}
            <div
              className={cn(
                'relative overflow-hidden bg-[#e3e7ec]',
                isFs ? 'min-h-0 flex-1' : 'aspect-[16/10] min-h-[260px] sm:aspect-[16/9]',
              )}
            >
              {/* soft desktop backdrop */}
              <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(120%_90%_at_20%_0%,#f0f3f6_0%,#dde2e8_60%,#d3d9e0_100%)]" />

              {/* camera */}
              <div
                ref={cameraRef}
                className="absolute inset-0 will-change-transform"
                style={{
                  transform: `translate(${(0.5 - cam.cx * cam.s) * 100}%, ${(0.5 - cam.cy * cam.s) * 100}%) scale(${cam.s})`,
                }}
              >
                {/* The app window fills the FULL camera viewport so the camera
                    zoom never crops content off the right edge. A subtle shadow
                    + border gives the "floating app" feel without needing a
                    desktop margin that would get clipped when zoomed. */}
                <div className="absolute inset-0">
                  <div
                    className={cn(
                      'flex h-full flex-col overflow-hidden bg-white shadow-2xl',
                      !navigated && idx === 0 && 'animate-fade-in-up',
                    )}
                  >
                    <BrowserChrome url={showUrl} />
                    {/* route loading hairline — runs right after the nav click */}
                    {inNav && !reduced && total > NAV_CLICK && total < NAV_MS + 150 && (
                      <div className="absolute left-0 right-0 top-[7.5%] z-20 h-[2px]">
                        <div
                          className="h-full rounded-full bg-[#0284c7]"
                          style={{
                            width: `${loadU < 1 ? 8 + loadU * 72 : 100}%`,
                            opacity: total < NAV_MS ? 1 : 1 - clamp01((total - NAV_MS) / 150),
                          }}
                        />
                      </div>
                    )}
                    <div className="relative flex min-h-0 flex-1">
                      <AppSidebar active={activeNav} />
                      <div className="flex min-w-0 flex-1 flex-col bg-[#f6f7f9]">
                        <AppTopbar title={showTopbar} />
                        {/* content area — real page changes live here */}
                        <div className="relative min-h-0 flex-1 overflow-hidden">
                          {/* outgoing page (previous view, finished state) */}
                          {showPrev && outU < 1 && (
                            <div
                              className="absolute inset-0"
                              style={{ opacity: 1 - outU, transform: `translateX(${-outU * 2.4}%)` }}
                              aria-hidden="true"
                            >
                              <prevChapter.View t={prevChapter.ms} />
                            </div>
                          )}
                          {/* incoming page */}
                          <div
                            className="absolute inset-0"
                            style={inU < 1 ? { opacity: inU, transform: `translateX(${(1 - inU) * 2.4}%)` } : undefined}
                          >
                            <chapter.View t={ct} />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                {/* cursor lives INSIDE the camera so it tracks content */}
                {!reduced && <TourCursor pos={pos} dip={dip} ripple={ripple} />}
              </div>

              {/* click-to-pause overlay (cursor is pointer-events-none) */}
              <button
                type="button"
                aria-label={playing ? 'Pause tour' : 'Play tour'}
                onClick={() => setPlaying((p) => !p)}
                className="absolute inset-0 h-full w-full cursor-default focus-visible:outline-none"
                tabIndex={-1}
              />

              {/* subtitle caption (like a video subtitle) — hidden in fullscreen
                  so the video can be watched clean, without text */}
              {!isFs && (
                <div className="pointer-events-none absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 via-black/25 to-transparent px-4 pb-3 pt-10">
                  <motion.div
                    key={`cap-${chapter.id}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={reduced ? { duration: 0 } : { duration: 0.35 }}
                    className="flex items-baseline gap-2.5"
                  >
                    <span className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-[#0284c7]">{chapter.n}</span>
                    <span className="text-[13px] font-semibold text-white drop-shadow">{chapter.title}</span>
                    <span className="hidden text-[11px] text-white/80 sm:inline">{chapter.sub}</span>
                  </motion.div>
                </div>
              )}
            </div>

            {/* Progress + chapters */}
            <div className="flex shrink-0 items-center gap-1.5 border-t border-gray-100 bg-white px-3.5 py-2.5">
              {CHAPTERS.map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => jumpTo(i)}
                  aria-label={`Jump to chapter: ${c.title}`}
                  className="group flex-1"
                >
                  <div className={cn('h-1 overflow-hidden rounded-full transition-colors', i === idx ? 'bg-gray-200' : 'bg-gray-100 group-hover:bg-gray-200')}>
                    <div
                      className="h-full rounded-full bg-[#0284c7] transition-[width] duration-150"
                      style={{ width: i < idx ? '100%' : i === idx ? `${pct}%` : '0%' }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Chapter chips */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {CHAPTERS.map((c, i) => (
              <button
                key={c.id}
                type="button"
                onClick={() => jumpTo(i)}
                className={cn(
                  'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all active:scale-95',
                  i === idx
                    ? 'border-[#0284c7] bg-[#0284c7]/[0.06] text-[#0284c7] shadow-sm'
                    : 'border-[#e5e5e5] bg-white text-gray-500 hover:border-gray-300 hover:text-gray-700',
                )}
              >
                <span className={cn('text-[9px] font-bold', i === idx ? 'text-[#0284c7]' : 'text-gray-300')}>{c.n}</span>
                {c.chip}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
