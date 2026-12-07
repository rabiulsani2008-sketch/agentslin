'use client'

import { MotionConfig, motion } from 'framer-motion'
import { useApp } from '@/lib/store'
import { Wordmark } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import {
  CheckCircle2, Code2, Headphones, Loader2, Menu, MessagesSquare, Play, ShieldCheck, Sparkles, Zap,
} from 'lucide-react'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { MockChatWindow } from './mock-chat'
import { HowItWorks } from './steps'
import { TryItSection } from './try-it'
import { FeaturesSection } from './features'
import { ProductTour } from './product-tour'
import { IntelligenceSection } from './intelligence'
import { SignInCard } from './sign-in-card'
import { Reveal } from './shared'

/* ------------------------------------------------------------------ *
 * Public landing page (shown when logged out).
 * Light theme — white cards on #f5f5f5 with #111 accents, matching
 * the existing auth screen. Footer sticks to the bottom via
 * min-h-screen flex flex-col + mt-auto.
 * ------------------------------------------------------------------ */

type NavId = 'how-it-works' | 'try-it' | 'features' | 'signin' | 'tour'

const NAV_LINKS: { label: string; id: NavId }[] = [
  { label: 'Tour', id: 'tour' },
  { label: 'How it works', id: 'how-it-works' },
  { label: 'Try it', id: 'try-it' },
  { label: 'Features', id: 'features' },
]

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/* The landing is intentionally light-theme (like the auth screen). If the
 * visitor has the app's dark mode enabled, the `.dark` class on <html>
 * would otherwise flip the shared CSS tokens and wash out the light page.
 * Re-declaring the light `:root` values inline pins the whole subtree to
 * the light palette regardless of theme. Values mirror globals.css. */
const LIGHT_TOKENS = {
  '--background': 'oklch(0.992 0.004 20)',
  '--foreground': 'oklch(0.21 0.02 20)',
  '--card': 'oklch(1 0 0)',
  '--card-foreground': 'oklch(0.21 0.02 20)',
  '--popover': 'oklch(1 0 0)',
  '--popover-foreground': 'oklch(0.21 0.02 20)',
  '--primary': 'oklch(0.62 0.15 240)',
  '--primary-foreground': 'oklch(0.99 0.005 240)',
  '--secondary': 'oklch(0.96 0.01 240)',
  '--secondary-foreground': 'oklch(0.28 0.02 240)',
  '--muted': 'oklch(0.968 0.006 240)',
  '--muted-foreground': 'oklch(0.52 0.018 240)',
  '--accent': 'oklch(0.94 0.03 240)',
  '--accent-foreground': 'oklch(0.32 0.06 240)',
  '--destructive': 'oklch(0.577 0.245 27.325)',
  '--border': 'oklch(0.91 0.008 240)',
  '--input': 'oklch(0.925 0.008 240)',
  '--ring': 'oklch(0.62 0.15 240)',
  '--coral': 'oklch(0.628 0.193 28)',
  '--coral-foreground': 'oklch(0.99 0.005 20)',
  '--violet-accent': 'oklch(0.58 0.08 300)',
  '--success': 'oklch(0.62 0.14 152)',
  '--warning': 'oklch(0.74 0.15 70)',
  '--chart-1': 'oklch(0.62 0.15 240)',
  '--chart-2': 'oklch(0.62 0.14 152)',
  '--chart-3': 'oklch(0.74 0.15 70)',
  '--chart-4': 'oklch(0.58 0.08 300)',
  '--chart-5': 'oklch(0.7 0.13 200)',
} as React.CSSProperties

/* ---------- Header ---------- */

function Header({ onNavigate, onDemo, loading }: { onNavigate: (id: NavId) => void; onDemo: () => void; loading: boolean }) {
  return (
    <header className="sticky top-0 z-50 border-b border-[#e8e8e8]/80 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className={`flex h-11 items-center rounded-xl px-1 ${FOCUS_RING}`}
          aria-label="AgentsLIN — back to top"
        >
          <Wordmark size={26} />
        </button>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Landing page sections">
          {NAV_LINKS.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onNavigate(l.id)}
              className={`flex h-11 items-center rounded-lg px-3.5 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground ${FOCUS_RING}`}
            >
              {l.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {/* Mobile section menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="h-11 w-11 border-[#e0e0e0] bg-white p-0 md:hidden" aria-label="Open section menu">
                <Menu className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {[...NAV_LINKS, { label: 'Product tour', id: 'tour' as const }, { label: 'Sign in', id: 'signin' as const }].map((l) => (
                <DropdownMenuItem key={l.id} onClick={() => onNavigate(l.id)} className="cursor-pointer">
                  {l.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="ghost"
            className="hidden h-11 px-4 sm:inline-flex"
            onClick={() => onNavigate('signin')}
          >
            Sign in
          </Button>
          <Button
            className="h-11 border-0 bg-[#111] px-4 text-white press-feedback hover:bg-[#333]"
            onClick={onDemo}
            disabled={loading}
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
            Try demo
          </Button>
        </div>
      </div>
    </header>
  )
}

/* ---------- Hero ---------- */

function Hero({ onNavigate, onDemo, loading }: { onNavigate: (id: NavId) => void; onDemo: () => void; loading: boolean }) {
  return (
    <section className="relative overflow-hidden">
      {/* Subtle dot-pattern backdrop */}
      <div
        aria-hidden="true"
        className="dot-bg absolute inset-0 opacity-30 [mask-image:radial-gradient(75%_60%_at_50%_0%,black,transparent)]"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20 lg:grid-cols-[1.05fr_1fr]">
        {/* Left — copy */}
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#e8e8e8] bg-white px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-success" />
            </span>
            AI support that actually knows your business
          </div>

          <h1 className="mt-5 text-4xl font-semibold leading-[1.06] tracking-tight text-foreground sm:text-5xl lg:text-[3.4rem]">
            Support that never says the <span className="text-primary">wrong thing</span>.
          </h1>

          <p className="mt-5 max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
            AgentsLIN turns your products, policies, and FAQs into a context-aware support
            agent — one that answers like your best employee, admits when it doesn&rsquo;t
            know, and hands tricky cases to your team.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button
              className="h-12 border-0 bg-[#111] px-6 text-sm text-white press-feedback hover:bg-[#333]"
              onClick={onDemo}
              disabled={loading}
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
              Try the live demo
            </Button>
            <Button
              variant="outline"
              className="h-12 border-[#e0e0e0] bg-white px-6 text-sm text-[#111] hover:bg-[#f5f5f5]"
              onClick={() => onNavigate('how-it-works')}
            >
              See how it works
            </Button>
          </div>

          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
            <CheckCircle2 className="size-3.5 shrink-0 text-success" />
            No credit card · full demo workspace included
          </p>
        </div>

        {/* Right — animated product mockup */}
        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-primary/15 via-transparent to-coral/15 blur-2xl"
          />

          {/* Floating concept chips */}
          <motion.div
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-5 right-2 z-10 hidden rounded-xl border border-[#e8e8e8] bg-white px-3 py-2 shadow-lg sm:block"
            aria-hidden="true"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-success">
              <CheckCircle2 className="size-3.5" /> Grounded answer
            </div>
          </motion.div>
          <motion.div
            animate={{ y: [0, 8, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 1.2 }}
            className="absolute -bottom-5 left-2 z-10 hidden rounded-xl border border-[#e8e8e8] bg-white px-3 py-2 shadow-lg sm:block"
            aria-hidden="true"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Headphones className="size-3.5 text-primary" /> Escalates to humans
            </div>
          </motion.div>

          <MockChatWindow />

          {/* Screen-reader description of the decorative animation */}
          <p className="sr-only">
            Animated demo conversation: a customer asks about hoodie stock, delivery times,
            and a refund. The AI answers from business context and escalates the refund
            request to a human.
          </p>
        </div>
      </div>
    </section>
  )
}

/* ---------- Sign-in / get-started section ---------- */

const SIGNIN_POINTS = [
  { icon: ShieldCheck, text: 'Never invents — escalates to your team when unsure.' },
  { icon: Zap, text: 'From blank page to live widget in minutes, not weeks.' },
  { icon: MessagesSquare, text: 'Structured business context — not a generic chatbot.' },
]

const START_STATS = [
  { icon: Zap, tint: 'bg-[#0284c7]/20 text-[#7cc7f5]', value: '5 min', label: 'to your first live answer' },
  { icon: Code2, tint: 'bg-emerald-400/15 text-emerald-300', value: '1 line', label: 'of code to install' },
  { icon: ShieldCheck, tint: 'bg-amber-400/15 text-amber-300', value: '0', label: 'invented answers' },
]

function SignInSection() {
  return (
    <section id="signin" className="scroll-mt-24 px-4 py-16 sm:px-6 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl bg-[#0b1220] shadow-2xl shadow-black/20">
            {/* Ambient glows + dot texture */}
            <div aria-hidden="true" className="absolute -left-24 -top-24 size-72 rounded-full bg-[#0284c7]/25 blur-3xl" />
            <div aria-hidden="true" className="absolute -bottom-32 -right-16 size-80 rounded-full bg-violet-500/20 blur-3xl" />
            <div aria-hidden="true" className="absolute -top-20 right-1/3 size-56 rounded-full bg-[#67c6f5]/10 blur-3xl" />
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-[0.14]"
              style={{ backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)', backgroundSize: '22px 22px' }}
            />

            <div className="relative grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-2 lg:gap-12 lg:p-14">
              {/* Left — pitch + stats */}
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#0d0d0d] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white shadow-lg shadow-black/30">
                  <img src="/logo.png" alt="" className="size-4 rounded-full object-cover" /> Get started
                </div>
                <h2 className="mt-4 text-2xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
                  Ready to build yours?
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-white/60 sm:text-base">
                  Describe your business, connect your context, ship a live agent — today.
                </p>

                <div className="mt-7 grid grid-cols-3 gap-3">
                  {START_STATS.map((s, i) => (
                    <motion.div
                      key={s.value + s.label}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: 0.15 + i * 0.1, duration: 0.4 }}
                      className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-sm"
                    >
                      <div className={`mb-2 flex size-8 items-center justify-center rounded-lg ${s.tint}`}>
                        <s.icon className="size-4" />
                      </div>
                      <div className="text-lg font-bold leading-none text-white">{s.value}</div>
                      <div className="mt-1 text-[10.5px] leading-snug text-white/50">{s.label}</div>
                    </motion.div>
                  ))}
                </div>

                <ul className="mt-7 space-y-2.5">
                  {SIGNIN_POINTS.map((f) => (
                    <li key={f.text} className="flex items-center gap-3">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#7cc7f5]">
                        <f.icon className="size-3.5" />
                      </span>
                      <span className="text-[13px] text-white/70">{f.text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Right — sign-in card pops on the dark panel */}
              <div className="flex justify-center lg:justify-end">
                <SignInCard />
              </div>
            </div>
          </div>
        </Reveal>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
          <Sparkles className="size-3.5 shrink-0 text-primary" />
          Demo account: demo@agentslin.app / demo1234
        </p>
      </div>
    </section>
  )
}

/* ---------- Footer ---------- */

function Footer({ onNavigate }: { onNavigate: (id: NavId) => void }) {
  return (
    <footer className="mt-auto border-t border-[#e8e8e8] bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-8 sm:flex-row sm:justify-between sm:px-6">
        <Wordmark size={22} />
        <p className="order-last text-center text-xs text-muted-foreground sm:order-none">
          © {new Date().getFullYear()} AgentsLIN — Context-aware AI customer support
        </p>
        <nav className="flex items-center gap-1" aria-label="Footer">
          {[
            { label: 'How it works', id: 'how-it-works' as NavId },
            { label: 'Features', id: 'features' as NavId },
            { label: 'Sign in', id: 'signin' as NavId },
          ].map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onNavigate(l.id)}
              className={`flex h-11 items-center rounded-lg px-3 text-xs font-medium text-muted-foreground transition hover:text-foreground ${FOCUS_RING}`}
            >
              {l.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  )
}

/* ---------- Page ---------- */

export function LandingPage() {
  const { demo, loading } = useApp()

  const navigate = (id: NavId) => {
    const el = document.getElementById(id)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (id === 'signin') {
      // Give smooth scrolling a moment, then focus the email field.
      window.setTimeout(() => {
        document.getElementById('signin-email')?.focus({ preventScroll: true })
      }, 650)
    }
  }

  const startDemo = async () => {
    try {
      await demo()
      toast.success('Demo workspace loaded')
    } catch (err: any) {
      toast.error(err.message || 'Could not load the demo')
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="flex min-h-screen flex-col bg-[#f5f5f5] text-foreground"
        style={LIGHT_TOKENS}
      >
        <Header onNavigate={navigate} onDemo={startDemo} loading={loading} />
        <main className="flex-1">
          <Hero onNavigate={navigate} onDemo={startDemo} loading={loading} />
          <ProductTour />
          <HowItWorks />
          <TryItSection />
          <FeaturesSection />
          <IntelligenceSection />
          <SignInSection />
        </main>
        <Footer onNavigate={navigate} />
      </div>
    </MotionConfig>
  )
}
