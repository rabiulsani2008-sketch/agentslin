'use client'

import { useEffect, useState } from 'react'
import { useApp, useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { ContextHealth, Agent, Deployment, WorkspaceSummary } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { VoiceOrb } from '@/components/voice-orb'
import { ImprovementsPanel } from '@/components/improvements-panel'
import { OnboardingChecklist } from '@/components/onboarding-checklist'
import { ContextHealthWidget } from '@/components/context-health-widget'
import { ActivityFeed } from '@/components/activity-feed'
import { toast } from 'sonner'
import {
  Database, Bot, Rocket, MessagesSquare, AlertTriangle, ArrowRight,
  Headphones, Package, Truck, RotateCcw, PenLine, Loader2, CheckCircle2, CircleDot, Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const GOALS = [
  { id: 'customer_support', label: 'Customer Support', icon: Headphones, color: 'text-primary' },
  { id: 'product_questions', label: 'Product Questions', icon: Package, color: 'text-warning' },
  { id: 'orders_delivery', label: 'Orders & Delivery', icon: Truck, color: 'text-success' },
  { id: 'returns_policies', label: 'Returns & Policies', icon: RotateCcw, color: 'text-violet-accent' },
]

export function HomeView() {
  const wsId = useWorkspaceId()
  const { setView, currentWorkspace, refreshWorkspaces } = useApp()
  const [health, setHealth] = useState<ContextHealth | null>(null)
  const [agent, setAgent] = useState<Agent | null>(null)
  const [deployment, setDeployment] = useState<Deployment | null>(null)
  const [convCount, setConvCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [prompt, setPrompt] = useState('')
  const [transcript, setTranscript] = useState('')
  const [thinking, setThinking] = useState(false)

  useEffect(() => {
    if (!wsId) return
    setLoading(true)
    Promise.all([
      api.context.get(wsId).then((d) => setHealth(d.health)).catch(() => {}),
      api.agent.get(wsId).then((d) => setAgent(d.agent)).catch(() => {}),
      api.deploy.list(wsId).then((d) => setDeployment(d.deployments.find((x) => x.status === 'published') ?? d.deployments[0] ?? null)).catch(() => {}),
      api.conversations.list(wsId).then((d) => setConvCount(d.conversations.length)).catch(() => {}),
    ]).finally(() => setLoading(false))
  }, [wsId])

  const startBuild = async (goal?: string) => {
    const text = (goal ? `I want ${goal.replace(/_/g, ' ')}. ` : '') + (prompt || transcript || '')
    if (!text.trim()) {
      setView('build')
      return
    }
    setThinking(true)
    try {
      // persist the prompt in sessionStorage for the build view to pick up
      sessionStorage.setItem('rf:buildPrompt', text.trim())
      setView('build')
    } finally {
      setThinking(false)
    }
  }

  if (!wsId) return null

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
      {/* Hero */}
      <section className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">
          Build an AI that understands {currentWorkspace?.name ?? 'your business'}.
        </h1>
        <p className="text-muted-foreground mt-1.5 text-sm sm:text-base">
          Tell us what you want your AI to handle. We&apos;ll assemble the context and generate a support agent.
        </p>
      </section>

      {/* Onboarding checklist */}
      <OnboardingChecklist />

      {/* Command input */}
      <Card className="mb-8 overflow-hidden group/command focus-within:ring-2 focus-within:ring-primary/30 transition">
        <CardContent className="p-0 relative">
          <div className="absolute inset-0 bg-grid opacity-30 pointer-events-none" />
          <div className="relative p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-2 text-[11px] font-medium text-muted-foreground/80">
              <Sparkles className="size-3 text-primary" /> AI COMMAND
            </div>
            <textarea
              value={prompt || transcript}
              onChange={(e) => { setPrompt(e.target.value); setTranscript('') }}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) startBuild() }}
              placeholder="Tell us what you want your AI to handle…  (e.g. “I run a clothing store. I want an AI that answers product questions, explains delivery and returns, recommends products, and sends difficult customers to my team.”)"
              className="w-full resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-muted-foreground/60 min-h-[88px]"
            />
          </div>
          <div className="relative flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t bg-muted/30">
            <div className="flex items-center gap-3">
              <VoiceOrb
                size={32}
                activeSize={56}
                onTranscript={(text, isFinal) => {
                  setTranscript((prev) => isFinal ? (prev + ' ' + text).trim() : (prev.replace(/\s+$/,'') + ' ' + text))
                  if (isFinal) setPrompt('')
                }}
              />
              <span className="text-xs text-muted-foreground hidden sm:inline">Press ⌘/Ctrl + Enter to start</span>
            </div>
            <Button onClick={() => startBuild()} disabled={thinking} className="group/btn glow-coral">
              {thinking ? <Loader2 className="size-4 mr-2 animate-spin" /> : <ArrowRight className="size-4 mr-2 transition-transform group-hover/btn:translate-x-0.5" />}
              Start building
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Suggested goals */}
      <section className="mb-8">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">Suggested goals</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {GOALS.map((g, i) => (
            <button key={g.id} onClick={() => startBuild(g.id)}
              style={{ animationDelay: `${i * 60}ms` }}
              className="group stagger-in rounded-xl border bg-card p-4 text-left hover:border-primary/40 hover-lift transition">
              <div className={cn('size-9 rounded-lg bg-muted flex items-center justify-center mb-3 group-hover:bg-primary/10 transition', g.color)}>
                <g.icon className="size-4.5" />
              </div>
              <div className="text-sm font-medium">{g.label}</div>
              <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                Configure <ArrowRight className="size-3" />
              </div>
            </button>
          ))}
        </div>
        <button onClick={() => { setPrompt(''); setView('build') }} className="mt-3 text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5">
          <PenLine className="size-3.5" /> Describe it yourself
        </button>
      </section>

      {/* Status cards */}
      <section>
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">Status</div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatusCard
            icon={Database}
            label="Business Context"
            value={loading ? '—' : `${health?.percent ?? 0}% ready`}
            status={loading ? 'loading' : (health?.ready ? 'ok' : (health && health.percent > 60 ? 'warn' : 'bad'))}
            onClick={() => setView('context')}
          />
          <StatusCard
            icon={Bot}
            label="Agent"
            value={loading ? '—' : agent ? (agent.status === 'published' ? 'Ready' : agent.status === 'ready' ? 'Needs publish' : 'Draft') : 'Not built'}
            status={loading ? 'loading' : agent?.status === 'published' ? 'ok' : agent ? 'warn' : 'bad'}
            onClick={() => setView('agent')}
          />
          <StatusCard
            icon={Rocket}
            label="Deployment"
            value={loading ? '—' : deployment ? (deployment.status === 'published' ? 'Live' : 'Draft') : 'Not deployed'}
            status={loading ? 'loading' : deployment?.status === 'published' ? 'ok' : 'warn'}
            onClick={() => setView('deploy')}
          />
          <StatusCard
            icon={MessagesSquare}
            label="Conversations"
            value={loading ? '—' : `${convCount}`}
            status="ok"
            onClick={() => setView('conversations')}
          />
        </div>
      </section>

      {/* Context health widget */}
      <section className="mt-6">
        <ContextHealthWidget />
      </section>

      {/* Attention items */}
      {health && health.issues.length > 0 && (
        <section className="mt-8">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Attention</div>
            <Badge variant="secondary">{health.issues.length} {health.issues.length === 1 ? 'thing' : 'things'} need review</Badge>
          </div>
          <div className="rounded-xl border bg-card divide-y">
            {health.issues.slice(0, 5).map((iss, i) => (
              <div key={i} className="flex items-center gap-3 p-3.5">
                <div className={cn('size-8 rounded-lg flex items-center justify-center shrink-0', iss.severity === 'warning' ? 'bg-warning/15 text-warning' : 'bg-muted text-muted-foreground')}>
                  <AlertTriangle className="size-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm">{iss.message}</div>
                  <div className="text-xs text-muted-foreground">{iss.area}{iss.action ? ` · ${iss.action}` : ''}</div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setView('context')}>Review <ArrowRight className="size-3.5 ml-1" /></Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Activity + Improvements two-column */}
      <section className="mt-8 grid lg:grid-cols-2 gap-4">
        <ActivityFeed />
        <ImprovementsPanel />
      </section>
    </div>
  )
}

function StatusCard({ icon: Icon, label, value, status, onClick }: {
  icon: any; label: string; value: string; status: 'ok' | 'warn' | 'bad' | 'loading'; onClick?: () => void
}) {
  const colors = {
    ok: 'text-success',
    warn: 'text-warning',
    bad: 'text-destructive',
    loading: 'text-muted-foreground',
  }
  const StatusIcon = status === 'ok' ? CheckCircle2 : status === 'warn' ? AlertTriangle : status === 'bad' ? CircleDot : Loader2
  if (status === 'loading') {
    return (
      <button onClick={onClick} className="text-left rounded-xl border bg-card p-4 hover:border-primary/30 hover-lift transition group">
        <div className="flex items-center justify-between mb-2">
          <div className="size-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition">
            <Icon className="size-4" />
          </div>
          <Loader2 className="size-4 text-muted-foreground animate-spin" />
        </div>
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="h-4 w-20 rounded shimmer mt-1.5" />
      </button>
    )
  }
  return (
    <button onClick={onClick} className="text-left rounded-xl border bg-card p-4 hover:border-primary/30 hover-lift transition group">
      <div className="flex items-center justify-between mb-2">
        <div className="size-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition">
          <Icon className="size-4" />
        </div>
        <StatusIcon className={cn('size-4', colors[status])} />
      </div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn('text-sm font-semibold mt-0.5', colors[status])}>{value}</div>
    </button>
  )
}
