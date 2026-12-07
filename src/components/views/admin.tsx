'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'
import {
  Activity, Server, Database, Bot, Zap, DollarSign, Clock, AlertTriangle,
  CheckCircle2, XCircle, ArrowLeft, Loader2, RefreshCw, ChevronRight, Cpu,
  Building2, MessageSquare, TrendingUp, ShieldCheck,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface OverviewData {
  system: Record<string, string>
  metrics: {
    activeWorkspaces: number
    liveAgents: number
    conversationsToday: number
    messagesToday: number
    requestsToday: number
    errorsToday: number
    unresolvedErrors: number
    avgResponseTimeMs: number
  }
  costs: { today: number; week: number; month: number; tokensInToday: number; tokensOutToday: number }
  recentRequests: any[]
}

export function AdminView() {
  const { setView } = useApp()
  const [overview, setOverview] = useState<OverviewData | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('overview')

  async function loadOverview() {
    setLoading(true)
    try { setOverview(await api.admin.overview()) }
    catch (e: any) { toast.error(e.message) }
    finally { setLoading(false) }
  }
  useEffect(() => { loadOverview() }, [])

  if (loading && !overview) return (
    <div className="p-8 flex items-center justify-center text-muted-foreground">
      <Loader2 className="size-5 animate-spin mr-2" /> Loading system control center…
    </div>
  )

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setView('home')}><ArrowLeft className="size-4" /></Button>
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" /> System Control Center
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">Private owner/developer control room — not visible to business users.</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={loadOverview} disabled={loading}>
          <RefreshCw className={cn('size-3.5 mr-1.5', loading && 'animate-spin')} /> Refresh
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="mt-5">
        <TabsList>
          <TabsTrigger value="overview" className="gap-1.5"><Activity className="size-3.5" /> Overview</TabsTrigger>
          <TabsTrigger value="requests" className="gap-1.5"><MessageSquare className="size-3.5" /> Requests</TabsTrigger>
          <TabsTrigger value="costs" className="gap-1.5"><DollarSign className="size-3.5" /> Costs</TabsTrigger>
          <TabsTrigger value="errors" className="gap-1.5"><AlertTriangle className="size-3.5" /> Errors</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          {overview && <OverviewTab data={overview} />}
        </TabsContent>
        <TabsContent value="requests" className="mt-4">
          <RequestsTab />
        </TabsContent>
        <TabsContent value="costs" className="mt-4">
          <CostsTab />
        </TabsContent>
        <TabsContent value="errors" className="mt-4">
          <ErrorsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ============ Overview Tab ============
function OverviewTab({ data }: { data: OverviewData }) {
  const systemItems = [
    { key: 'api', label: 'API', icon: Server },
    { key: 'database', label: 'Database', icon: Database },
    { key: 'contextEngine', label: 'Context Engine', icon: Cpu },
    { key: 'aiGateway', label: 'AI Gateway', icon: Bot },
    { key: 'openRouter', label: 'OpenRouter', icon: Zap },
    { key: 'storage', label: 'Storage', icon: Database },
  ]
  const metrics = [
    { label: 'Active Workspaces', value: data.metrics.activeWorkspaces, icon: Building2 },
    { label: 'Live Agents', value: data.metrics.liveAgents, icon: Bot },
    { label: 'Messages Today', value: data.metrics.messagesToday, icon: MessageSquare },
    { label: 'AI Requests Today', value: data.metrics.requestsToday, icon: Zap },
    { label: 'Errors Today', value: data.metrics.errorsToday, icon: AlertTriangle, warn: data.metrics.errorsToday > 0 },
    { label: 'Avg Response Time', value: `${(data.metrics.avgResponseTimeMs / 1000).toFixed(2)}s`, icon: Clock },
  ]
  const costs = [
    { label: 'Cost Today', value: `$${data.costs.today.toFixed(4)}`, icon: DollarSign },
    { label: 'Cost This Week', value: `$${data.costs.week.toFixed(4)}`, icon: TrendingUp },
    { label: 'Cost This Month', value: `$${data.costs.month.toFixed(4)}`, icon: TrendingUp },
    { label: 'Tokens Today', value: `${(data.costs.tokensInToday + data.costs.tokensOutToday).toLocaleString()}`, icon: Cpu },
  ]

  return (
    <div className="space-y-5">
      {/* System health */}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">System health</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {systemItems.map((s) => {
              const status = data.system[s.key] || 'unknown'
              const isHealthy = status === 'healthy' || status === 'connected'
              return (
                <div key={s.key} className="flex items-center gap-2.5 rounded-lg border p-3">
                  <s.icon className="size-4 text-muted-foreground" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{s.label}</div>
                    <div className="flex items-center gap-1.5">
                      <span className={cn('size-2 rounded-full', isHealthy ? 'bg-success' : 'bg-destructive')} />
                      <span className={cn('text-xs capitalize', isHealthy ? 'text-success' : 'text-destructive')}>{status}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {metrics.map((m) => (
          <Card key={m.label} className="p-4">
            <div className="flex items-center justify-between mb-2">
              <m.icon className={cn('size-4', m.warn ? 'text-warning' : 'text-muted-foreground')} />
              {m.warn && <Badge variant="secondary" className="text-[9px] text-warning">!</Badge>}
            </div>
            <div className="text-2xl font-semibold tabular-nums">{m.value}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{m.label}</div>
          </Card>
        ))}
      </div>

      {/* Costs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {costs.map((c) => (
          <Card key={c.label} className="p-4">
            <c.icon className="size-4 text-primary mb-2" />
            <div className="text-xl font-semibold tabular-nums">{c.value}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{c.label}</div>
          </Card>
        ))}
      </div>

      {/* Recent requests */}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Recent AI requests</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="divide-y">
            {data.recentRequests.length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">No requests yet.</div>}
            {data.recentRequests.map((r) => (
              <div key={r.id} className="flex items-center gap-3 p-3 hover:bg-muted/30">
                <Badge variant="outline" className="font-mono text-[10px] shrink-0">#{r.requestId}</Badge>
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate">{r.customerMessage}</div>
                  <div className="text-[10px] text-muted-foreground">{r.workspace} · {r.model}</div>
                </div>
                <OutcomeBadge outcome={r.outcome} />
                <div className="text-right text-[10px] text-muted-foreground shrink-0">
                  <div>{(r.latencyMs / 1000).toFixed(2)}s</div>
                  <div>${r.costUsd.toFixed(5)}</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ============ Requests Tab ============
function RequestsTab() {
  const [requests, setRequests] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<any | null>(null)
  const [outcomeFilter, setOutcomeFilter] = useState('all')

  async function load() {
    setLoading(true)
    try {
      const d = await api.admin.requests({ limit: 50, outcome: outcomeFilter })
      setRequests(d.requests); setTotal(d.total)
    } catch { /* ignore */ } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [outcomeFilter])

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        {['all', 'success', 'escalated', 'uncertain', 'error'].map((o) => (
          <button key={o} onClick={() => setOutcomeFilter(o)}
            className={cn('rounded-full px-3 py-1 text-xs font-medium transition capitalize',
              outcomeFilter === o ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/70')}>
            {o}
          </button>
        ))}
        <span className="text-xs text-muted-foreground ml-auto">{total} total</span>
      </div>

      <div className="rounded-xl border divide-y">
        {loading ? (
          <div className="p-6 text-center text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin inline mr-2" /> Loading…</div>
        ) : requests.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">No requests found.</div>
        ) : (
          requests.map((r) => (
            <button key={r.id} onClick={() => setDetail(r)} className="w-full flex items-center gap-3 p-3 hover:bg-muted/30 text-left">
              <Badge variant="outline" className="font-mono text-[10px] shrink-0">#{r.requestId}</Badge>
              <div className="flex-1 min-w-0">
                <div className="text-sm truncate">{r.customerMessage}</div>
                <div className="text-[10px] text-muted-foreground">{r.workspace.name} · {r.model} · {new Date(r.createdAt).toLocaleString()}</div>
              </div>
              <OutcomeBadge outcome={r.outcome} />
              <div className="text-right text-[10px] text-muted-foreground shrink-0">
                <div>{(r.latencyMs / 1000).toFixed(2)}s</div>
                <div>{r.tokensIn + r.tokensOut} tok</div>
              </div>
              <ChevronRight className="size-4 text-muted-foreground shrink-0" />
            </button>
          ))
        )}
      </div>

      {/* Request detail dialog */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl" aria-describedby={undefined}>
          {detail && <RequestDetail req={detail} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RequestDetail({ req }: { req: any }) {
  const ctx = safe(req.contextCategories)
  const sources = safe(req.sourcesUsed)
  const rules = safe(req.rulesTriggered)
  const stages = [
    { label: 'Request received', time: '0ms', done: true },
    { label: 'Context retrieved', time: '~50ms', done: true, detail: `${(ctx?.products || 0) + (ctx?.policies || 0) + (ctx?.rules || 0)} items` },
    { label: 'Model called', time: `${req.latencyMs}ms`, done: true, detail: req.model },
    { label: 'Response validated', time: '~5ms', done: true },
    { label: 'Response sent', time: `${req.latencyMs}ms`, done: true, detail: req.outcome },
  ]
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-base">
          Request <span className="font-mono text-primary">#{req.requestId}</span>
          <OutcomeBadge outcome={req.outcome} />
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-4 max-h-[70vh] overflow-y-auto scroll-thin">
        {/* Timeline */}
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Request flow</div>
          <div className="relative pl-4 space-y-3">
            <div className="absolute left-[3px] top-2 bottom-2 w-px bg-border" />
            {stages.map((s, i) => (
              <div key={i} className="relative">
                <div className={cn('absolute -left-4 top-1 size-2 rounded-full ring-2 ring-background', s.done ? 'bg-success' : 'bg-muted-foreground')} />
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{s.label}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">{s.time}</span>
                </div>
                {s.detail && <div className="text-xs text-muted-foreground">{s.detail}</div>}
              </div>
            ))}
          </div>
        </div>

        {/* Customer message + AI response */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="rounded-lg border p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">Customer message</div>
            <div className="text-sm">{req.customerMessage}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1">AI response</div>
            <div className="text-sm whitespace-pre-wrap line-clamp-6">{req.aiResponse}</div>
          </div>
        </div>

        {/* Context used */}
        {ctx && (
          <div className="rounded-lg border p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Context retrieved</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <Stat label="Products" value={ctx.products} />
              <Stat label="Policies" value={ctx.policies} />
              <Stat label="Rules" value={ctx.rules} />
              <Stat label="FAQs" value={ctx.faqs} />
              <Stat label="Conflicts" value={ctx.conflicts} warn={ctx.conflicts > 0} />
            </div>
          </div>
        )}

        {/* Sources + rules */}
        <div className="grid sm:grid-cols-2 gap-3">
          {sources?.length > 0 && (
            <div className="rounded-lg border p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Sources used</div>
              <div className="space-y-1">
                {sources.map((s: any, i: number) => (
                  <div key={i} className="text-xs flex items-center justify-between">
                    <span>{s.name}</span>
                    <span className="text-muted-foreground">{s.type} · p{s.priority}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {rules?.length > 0 && (
            <div className="rounded-lg border p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">Rules triggered</div>
              <div className="space-y-0.5">
                {rules.map((r: string, i: number) => <div key={i} className="text-xs">• {r}</div>)}
              </div>
            </div>
          )}
        </div>

        {/* Cost + tokens */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Stat label="Input tokens" value={req.tokensIn} />
          <Stat label="Output tokens" value={req.tokensOut} />
          <Stat label="Latency" value={`${(req.latencyMs / 1000).toFixed(2)}s`} />
          <Stat label="Est. cost" value={`$${req.costUsd.toFixed(5)}`} />
        </div>

        {req.errorMessage && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <div className="text-xs font-semibold text-destructive mb-1">Error</div>
            <div className="text-xs">{req.errorMessage}</div>
          </div>
        )}
      </div>
    </>
  )
}

// ============ Costs Tab ============
function CostsTab() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.admin.costs().then(setData).catch(() => {}).finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="p-6 text-center text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin inline mr-2" />Loading costs…</div>
  if (!data) return null

  return (
    <div className="space-y-4">
      {/* Total */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4"><DollarSign className="size-4 text-primary mb-2" /><div className="text-xl font-semibold">${data.total.cost.toFixed(4)}</div><div className="text-xs text-muted-foreground">Total cost this month</div></Card>
        <Card className="p-4"><Cpu className="size-4 text-primary mb-2" /><div className="text-xl font-semibold tabular-nums">{data.total.tokens.toLocaleString()}</div><div className="text-xs text-muted-foreground">Total tokens</div></Card>
        <Card className="p-4"><Zap className="size-4 text-primary mb-2" /><div className="text-xl font-semibold tabular-nums">{data.total.requests}</div><div className="text-xs text-muted-foreground">Total requests</div></Card>
        <Card className="p-4"><Clock className="size-4 text-primary mb-2" /><div className="text-xl font-semibold">{(data.total.avgLatencyMs / 1000).toFixed(2)}s</div><div className="text-xs text-muted-foreground">Avg latency</div></Card>
      </div>

      {/* By workspace */}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Cost by workspace</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="divide-y">
            {data.byWorkspace.length === 0 && <div className="p-4 text-center text-sm text-muted-foreground">No data yet.</div>}
            {data.byWorkspace.map((w: any) => (
              <div key={w.workspaceId} className="flex items-center gap-3 p-3">
                <Building2 className="size-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{w.workspace}</div>
                  <div className="text-[10px] text-muted-foreground">{w.requests} requests · {w.tokens.toLocaleString()} tokens · {w.errors} errors</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold">${w.cost.toFixed(4)}</div>
                  <div className="text-[10px] text-muted-foreground">${w.avgCostPerRequest.toFixed(5)}/req</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* By model */}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Cost by model</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="divide-y">
            {data.byModel.length === 0 && <div className="p-4 text-center text-sm text-muted-foreground">No data yet.</div>}
            {data.byModel.map((m: any) => (
              <div key={m.model} className="flex items-center gap-3 p-3">
                <Cpu className="size-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium font-mono">{m.model}</div>
                  <div className="text-[10px] text-muted-foreground">{m.requests} requests · {m.tokens.toLocaleString()} tokens</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold">${m.cost.toFixed(4)}</div>
                  <div className="text-[10px] text-muted-foreground">${m.avgCostPerRequest.toFixed(5)}/req</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ============ Errors Tab ============
function ErrorsTab() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [category, setCategory] = useState('all')

  async function load() {
    setLoading(true)
    try { setData(await api.admin.errors(category)) }
    catch { /* ignore */ } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [category])

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        {['all', 'ai', 'openrouter', 'context', 'database', 'deployment', 'auth', 'widget'].map((c) => (
          <button key={c} onClick={() => setCategory(c)}
            className={cn('rounded-full px-3 py-1 text-xs font-medium transition capitalize',
              category === c ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/70')}>
            {c}
          </button>
        ))}
      </div>

      <div className="rounded-xl border divide-y">
        {loading ? (
          <div className="p-6 text-center text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin inline mr-2" />Loading…</div>
        ) : !data || data.errors.length === 0 ? (
          <div className="p-6 text-center">
            <CheckCircle2 className="size-8 mx-auto text-success/60 mb-2" />
            <div className="text-sm font-medium">No errors</div>
            <div className="text-xs text-muted-foreground mt-0.5">All clear in this category.</div>
          </div>
        ) : (
          data.errors.map((e: any) => (
            <div key={e.id} className="flex items-start gap-3 p-3">
              <div className="size-7 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                <XCircle className="size-3.5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[9px] capitalize">{e.category}</Badge>
                  <span className="text-sm font-medium">{e.message}</span>
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">{new Date(e.createdAt).toLocaleString()}</div>
              </div>
              {!e.resolved && (
                <Button size="sm" variant="ghost" className="text-xs h-7" onClick={async () => { await api.admin.resolveError(e.id); load() }}>Resolve</Button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

// ============ Shared ============
function OutcomeBadge({ outcome }: { outcome: string }) {
  const cfg: Record<string, { label: string; cls: string }> = {
    success: { label: 'Success', cls: 'bg-success/15 text-success' },
    escalated: { label: 'Escalated', cls: 'bg-warning/15 text-warning' },
    uncertain: { label: 'Uncertain', cls: 'bg-violet-accent/15 text-violet-accent' },
    refused: { label: 'Refused', cls: 'bg-destructive/10 text-destructive' },
    error: { label: 'Error', cls: 'bg-destructive/15 text-destructive' },
  }
  const c = cfg[outcome] || { label: outcome, cls: 'bg-muted' }
  return <Badge variant="secondary" className={cn('text-[9px] shrink-0', c.cls)}>{c.label}</Badge>
}
function Stat({ label, value, warn }: { label: string; value: any; warn?: boolean }) {
  return (
    <div className="rounded-md bg-muted/40 px-2.5 py-1.5">
      <div className="text-[10px] text-muted-foreground">{label}</div>
      <div className={cn('text-sm font-semibold', warn ? 'text-warning' : '')}>{value}</div>
    </div>
  )
}
function safe(s: string | null | undefined): any { if (!s) return null; try { return JSON.parse(s) } catch { return null } }

// Import at the end to avoid circular deps issue in this file
import { useApp } from '@/lib/store'
