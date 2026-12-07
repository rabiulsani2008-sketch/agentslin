'use client'

import { motion, type Transition } from 'framer-motion'
import {
  Bot, Check, CheckCircle2, Database, FileQuestion, FileSpreadsheet, FileText,
  FlaskConical, Loader2, MessageCircle, MoveHorizontal, PenLine, Rocket,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { SectionHeading, TypedText, useCycleKey, usePrefersReducedMotion } from './shared'

/* ------------------------------------------------------------------ *
 * "How it works" — five visual, endlessly-looping mini-UIs.
 * Each animation replays every CYCLE_MS via a remount key; all motion
 * is transform/opacity only (framer-motion + existing CSS utilities).
 * Under prefers-reduced-motion every mini-UI freezes into its final,
 * fully-populated state (instant transitions, no looping, no pulses).
 * ------------------------------------------------------------------ */

const CYCLE_MS = 6000

/** Instant transition used instead of the scripted one when the user
 *  prefers reduced motion — everything snaps straight to its final state. */
const INSTANT: Transition = { duration: 0 }

/* ---------- Step 1 · Describe — a form that fills itself in ---------- */

function DescribeAnim() {
  const reduced = usePrefersReducedMotion()
  const cycle = useCycleKey(CYCLE_MS, !reduced)
  return (
    <div key={cycle} className="flex h-full flex-col justify-center gap-3 px-3 py-3">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? INSTANT : { duration: 0.4 }}
        className="rounded-lg border border-[#e8e8e8] bg-white p-3 shadow-sm"
      >
        <div className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Business name
        </div>
        <div className="flex h-8 items-center rounded-md border border-[#e8e8e8] bg-[#fafafa] px-2.5 text-xs">
          <TypedText text="Samsung Bangladesh" speed={85} className="font-medium text-foreground" />
          {!reduced && (
            <span className="ml-0.5 h-3.5 w-[2px] shrink-0 animate-pulse rounded-full bg-primary" />
          )}
        </div>
      </motion.div>
      <div className="flex flex-wrap gap-1.5 px-0.5">
        {['Electronics store', 'Dhaka', 'BDT'].map((chip, i) => (
          <motion.span
            key={chip}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={
              reduced ? INSTANT : { delay: 1.6 + i * 0.3, type: 'spring', stiffness: 420, damping: 22 }
            }
            className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-medium text-primary"
          >
            {chip}
          </motion.span>
        ))}
      </div>
    </div>
  )
}

/* ---------- Step 2 · Connect context — sources slide in, checks tick ---------- */

const SOURCES = [
  { icon: FileSpreadsheet, name: 'Catalog.csv', meta: '128 products', tint: 'bg-success/10 text-success' },
  { icon: FileText, name: 'Policy.pdf', meta: 'Returns & refunds', tint: 'bg-warning/15 text-warning' },
  { icon: FileQuestion, name: 'FAQ.md', meta: '36 answers', tint: 'bg-primary/10 text-primary' },
]

function ConnectAnim() {
  const reduced = usePrefersReducedMotion()
  const cycle = useCycleKey(CYCLE_MS, !reduced)
  return (
    <div key={cycle} className="flex h-full flex-col justify-center gap-2 px-3 py-3">
      {SOURCES.map((s, i) => {
        const d = i * 1.05
        return (
          <motion.div
            key={s.name}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={reduced ? INSTANT : { delay: d, duration: 0.4 }}
            className="flex items-center gap-2.5 rounded-lg border border-[#e8e8e8] bg-white px-2.5 py-1.5 shadow-sm"
          >
            <div className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', s.tint)}>
              <s.icon className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[11px] font-medium text-foreground">{s.name}</div>
              <div className="text-[9px] text-muted-foreground">{s.meta}</div>
            </div>
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={
                reduced ? INSTANT : { delay: d + 0.55, type: 'spring', stiffness: 500, damping: 24 }
              }
              className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success"
            >
              <Check className="size-3" strokeWidth={3} />
            </motion.div>
          </motion.div>
        )
      })}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={reduced ? INSTANT : { delay: 3.5 }}
        className="flex items-center gap-1.5 pl-0.5 pt-0.5 text-[10px] font-medium text-success"
      >
        <CheckCircle2 className="size-3 shrink-0" /> Context connected — answers stay grounded
      </motion.div>
    </div>
  )
}

/* ---------- Step 3 · AI builds your agent — progress + capability chips ---------- */

function BuildAnim() {
  const reduced = usePrefersReducedMotion()
  const cycle = useCycleKey(CYCLE_MS, !reduced)
  return (
    <div key={cycle} className="flex h-full flex-col items-center justify-center gap-2.5 px-3 py-3 text-center">
      <motion.div
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={
          reduced ? INSTANT : { type: 'spring', stiffness: 300, damping: 18 }
        }
        className="relative flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary/70 text-white shadow-lg"
      >
        <Bot className="size-6" />
        <motion.span
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={
            reduced ? INSTANT : { delay: 2.8, type: 'spring', stiffness: 500, damping: 20 }
          }
          className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-success text-white shadow"
        >
          <Check className="size-3" strokeWidth={3} />
        </motion.span>
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={reduced ? INSTANT : { delay: 0.35 }}
        className="text-xs font-semibold text-foreground"
      >
        Samsung Assistant
      </motion.div>

      {/* Status crossfade: "reading…" → "ready" */}
      <div className="relative h-4 w-full overflow-hidden">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          transition={
            reduced
              ? INSTANT
              : { duration: 2.8, times: [0, 0.12, 0.86, 1], ease: 'linear' }
          }
          className="absolute inset-0 text-[10px] text-muted-foreground"
        >
          Reading your context…
        </motion.div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduced ? INSTANT : { delay: 2.8 }}
          className="absolute inset-0 text-[10px] font-semibold text-success"
        >
          Agent ready
        </motion.div>
      </div>

      <div className="h-1 w-4/5 overflow-hidden rounded-full bg-muted">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={reduced ? INSTANT : { delay: 0.3, duration: 2.4, ease: 'easeInOut' }}
          className="h-full origin-left rounded-full bg-primary"
        />
      </div>

      <div className="flex flex-wrap justify-center gap-1">
        {['Knows products', 'Escalates refunds', 'Never invents'].map((chip, i) => (
          <motion.span
            key={chip}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={
              reduced ? INSTANT : { delay: 3 + i * 0.25, type: 'spring', stiffness: 420, damping: 22 }
            }
            className="rounded-full border border-[#e8e8e8] bg-white px-2 py-0.5 text-[9.5px] font-medium text-muted-foreground"
          >
            {chip}
          </motion.span>
        ))}
      </div>
    </div>
  )
}

/* ---------- Step 4 · Test it — exchange + spinner→PASS verdict ---------- */

function TestAnim() {
  const reduced = usePrefersReducedMotion()
  const cycle = useCycleKey(CYCLE_MS, !reduced)
  return (
    <div key={cycle} className="flex h-full flex-col justify-center gap-2 px-3 py-3">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? INSTANT : { delay: 0.2, duration: 0.35 }}
        className="flex justify-end"
      >
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3 py-1.5 text-[11px] leading-snug text-white">
          When will my order arrive?
        </div>
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? INSTANT : { delay: 1.0, duration: 0.35 }}
        className="flex justify-start"
      >
        <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-[#e8e8e8] bg-white px-3 py-1.5 text-[11px] leading-snug text-foreground shadow-sm">
          Dhaka orders arrive in 24–48 hours — free above BDT 50,000.
        </div>
      </motion.div>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={reduced ? INSTANT : { delay: 1.9 }}
        className="mt-1.5 flex justify-center"
      >
        {/* Stacked verdict chip: spinner crossfades into PASS */}
        <div className="grid">
          <motion.div
            animate={{ opacity: 0 }}
            transition={reduced ? INSTANT : { delay: 3.4, duration: 0.25 }}
            className="col-start-1 row-start-1 flex items-center justify-center gap-1.5 rounded-full border border-[#e8e8e8] bg-white px-3 py-1 text-[10px] font-medium text-muted-foreground shadow-sm"
          >
            <Loader2 className="size-3 animate-spin" /> Checking answer…
          </motion.div>
          <motion.div
            initial={{ opacity: 0, scale: 0.75 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={
              reduced ? INSTANT : { delay: 3.4, type: 'spring', stiffness: 450, damping: 22 }
            }
            className="col-start-1 row-start-1 flex items-center justify-center gap-1.5 rounded-full bg-success/15 px-3 py-1 text-[10px] font-bold tracking-wide text-success"
          >
            <CheckCircle2 className="size-3.5" /> PASS
          </motion.div>
        </div>
      </motion.div>
    </div>
  )
}

/* ---------- Step 5 · Deploy — pulsing launcher, panel slides up ---------- */

function DeployAnim() {
  const reduced = usePrefersReducedMotion()
  const cycle = useCycleKey(CYCLE_MS, !reduced)
  return (
    <div key={cycle} className="relative h-full overflow-hidden rounded-lg border border-[#e8e8e8] bg-[#f8f8f9]">
      {/* Mini website skeleton */}
      <div className="flex h-full flex-col gap-2 p-2.5">
        <div className="flex items-center gap-1.5">
          <div className="size-2.5 rounded-sm bg-foreground/20" />
          <div className="h-1.5 w-10 rounded bg-foreground/15" />
          <div className="ml-auto h-1.5 w-7 rounded bg-foreground/10" />
        </div>
        <div className="mt-1.5 h-2.5 w-3/5 rounded bg-foreground/15" />
        <div className="h-1.5 w-2/5 rounded bg-foreground/10" />
        <div className="mt-auto grid grid-cols-3 gap-1.5 pb-0.5">
          <div className="h-9 rounded-md bg-foreground/5" />
          <div className="h-9 rounded-md bg-foreground/5" />
          <div className="h-9 rounded-md bg-foreground/5" />
        </div>
      </div>

      {/* Live badge */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reduced ? INSTANT : { delay: 3.0, type: 'spring', stiffness: 450, damping: 22 }}
        className="absolute left-2.5 top-2.5 flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[9px] font-bold text-success"
      >
        <span className="size-1.5 rounded-full bg-success" /> LIVE
      </motion.div>

      {/* Pulsing chat launcher */}
      <motion.div
        initial={{ opacity: 0, scale: 0.4 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reduced ? INSTANT : { delay: 0.5, type: 'spring', stiffness: 380, damping: 20 }}
        className="absolute bottom-3 right-3"
      >
        {!reduced && (
          <motion.div
            animate={{ scale: [1, 1.5], opacity: [0.5, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, delay: 1.1, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full bg-primary/50"
          />
        )}
        <div className="relative flex size-9 items-center justify-center rounded-full bg-primary text-white shadow-lg">
          <MessageCircle className="size-4.5" />
        </div>
      </motion.div>

      {/* Widget panel slides up over the site */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={
          reduced ? INSTANT : { delay: 1.8, duration: 0.45, ease: [0.22, 1, 0.36, 1] }
        }
        className="absolute bottom-3 right-3 w-[78%] overflow-hidden rounded-xl border border-[#e8e8e8] bg-white shadow-xl"
      >
        <div className="flex items-center gap-1.5 bg-primary px-2.5 py-1.5 text-white">
          <div className="size-4 rounded bg-white/25" />
          <div className="text-[9px] font-bold">Support</div>
          <div className="ml-auto flex items-center gap-1 text-[8px] opacity-85">
            <span className="size-1 rounded-full bg-green-300" /> Online
          </div>
        </div>
        <div className="space-y-1.5 p-2">
          <div className="ml-auto w-3/4 rounded-lg rounded-br-sm bg-primary px-2 py-1 text-[9px] leading-snug text-white">
            Do you ship outside Dhaka?
          </div>
          <div className="w-4/5 rounded-lg rounded-bl-sm border border-[#ececec] bg-white px-2 py-1 text-[9px] leading-snug text-foreground">
            Yes — nationwide delivery in 2–4 days.
          </div>
        </div>
      </motion.div>
    </div>
  )
}

/* ---------- Section ---------- */

const STEPS = [
  {
    n: '01',
    icon: PenLine,
    tint: 'bg-primary/10 text-primary',
    title: 'Describe',
    desc: 'Tell us about your business in plain words — it becomes a structured profile.',
    anim: DescribeAnim,
  },
  {
    n: '02',
    icon: Database,
    tint: 'bg-success/10 text-success',
    title: 'Connect context',
    desc: 'Attach your catalog, policies, and FAQs — the agent answers only from these.',
    anim: ConnectAnim,
  },
  {
    n: '03',
    icon: Bot,
    tint: 'bg-violet-accent/10 text-violet-accent',
    title: 'AI builds your agent',
    desc: 'A grounded agent is generated with your tone, products, and rules.',
    anim: BuildAnim,
  },
  {
    n: '04',
    icon: FlaskConical,
    tint: 'bg-warning/15 text-warning',
    title: 'Test it',
    desc: 'Rehearse real questions and get pass / fail verdicts before launch.',
    anim: TestAnim,
  },
  {
    n: '05',
    icon: Rocket,
    tint: 'bg-coral/10 text-coral',
    title: 'Deploy',
    desc: 'One script tag puts the widget on your site — live in minutes.',
    anim: DeployAnim,
  },
]

function StepCard({
  n,
  icon: Icon,
  tint,
  title,
  desc,
  children,
}: {
  n: string
  icon: typeof PenLine
  tint: string
  title: string
  desc: string
  children: React.ReactNode
}) {
  return (
    <div className="w-[80%] shrink-0 snap-center sm:w-[46%] lg:w-auto">
      <div className="flex h-full flex-col rounded-2xl border border-[#e8e8e8] bg-white p-4 shadow-sm transition hover:border-primary/30 hover-lift">
        <div className="mb-3.5 flex items-center gap-3">
          <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', tint)}>
            <Icon className="size-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Step {n}
            </div>
            <div className="truncate text-sm font-semibold text-foreground">{title}</div>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="mb-3.5 h-[170px] overflow-hidden rounded-xl border border-border/70 bg-muted/40"
        >
          {children}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{desc}</p>
      </div>
    </div>
  )
}

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading
          eyebrow="How it works"
          title="From blank page to live agent in five steps."
          sub="Every card below is the real product, condensed into a few seconds. Watch each step play out."
        />
        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground lg:hidden">
          <MoveHorizontal className="size-3.5" /> Swipe to see all five steps
        </p>
        <div className="mt-8 -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-3 lg:gap-5 lg:overflow-visible lg:pb-0 xl:grid-cols-5">
          {STEPS.map((s) => (
            <StepCard key={s.n} n={s.n} icon={s.icon} tint={s.tint} title={s.title} desc={s.desc}>
              <s.anim />
            </StepCard>
          ))}
        </div>
      </div>
    </section>
  )
}
