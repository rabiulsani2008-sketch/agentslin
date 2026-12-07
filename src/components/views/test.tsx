'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { TestRun, TestResult } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { toast } from 'sonner'
import {
  FlaskConical, Play, Loader2, CheckCircle2, AlertTriangle, XCircle, ChevronDown,
  Database, Link2, ArrowRight, Wand2, AlertOctagon, RotateCcw, ListChecks, MessageSquare,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { LiveChat } from '@/components/live-chat'

const CATEGORIES: Record<string, { label: string; color: string }> = {
  normal: { label: 'Normal question', color: 'bg-muted text-muted-foreground' },
  product: { label: 'Product question', color: 'bg-warning/15 text-warning' },
  policy: { label: 'Policy question', color: 'bg-success/15 text-success' },
  unknown: { label: 'Unknown question', color: 'bg-violet-accent/15 text-violet-accent' },
  conflict: { label: 'Conflicting info', color: 'bg-warning/15 text-warning' },
  difficult: { label: 'Difficult customer', color: 'bg-destructive/10 text-destructive' },
  escalation: { label: 'Escalation case', color: 'bg-primary/10 text-primary' },
}

export function TestView() {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [tests, setTests] = useState<TestRun[]>([])
  const [running, setRunning] = useState(false)
  const [active, setActive] = useState<TestRun | null>(null)
  const [mode, setMode] = useState<'batch' | 'live'>('batch')
  const [agentId, setAgentId] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null)

  async function load() {
    if (!wsId) return
    try {
      const [d, ag] = await Promise.all([api.test.list(wsId), api.agent.get(wsId)])
      setTests(d.tests); if (d.tests[0]) setActive(d.tests[0])
      setAgentId(ag.agent?.id ?? null)
    }
    catch (e: any) { toast.error(e.message) }
  }
  useEffect(() => { load() }, [wsId])

  const run = async (batch: 10 | 50) => {
    if (!wsId) return
    setRunning(true)
    setProgress({ current: 0, total: batch })
    // Simulate progress updates since the API runs all tests then returns
    const progressInterval = setInterval(() => {
      setProgress((p) => p ? { ...p, current: Math.min(p.current + 1, p.total - 1) } : null)
    }, 2000)
    try {
      const { test, results } = await api.test.run(wsId, batch)
      clearInterval(progressInterval)
      setProgress({ current: batch, total: batch })
      const full: TestRun = { ...test, results }
      setActive(full)
      await load()
      toast.success(`Test complete: ${results.length} messages`)
    } catch (e: any) { toast.error(e.message) } finally {
      clearInterval(progressInterval)
      setRunning(false)
      setProgress(null)
    }
  }

  if (!wsId) return null

  // Normalize: backend may return summary as a JSON string (SQLite) or parsed object
  const summaryRaw = active?.summary as any
  const summary: Record<string, { pass: number; review: number; fail: number }> =
    typeof summaryRaw === 'string' ? safeSummary(summaryRaw) : (summaryRaw ?? {})
  const totalPass = Object.values(summary).reduce((s: number, c: any) => s + (c?.pass || 0), 0)
  const totalReview = Object.values(summary).reduce((s: number, c: any) => s + (c?.review || 0), 0)
  const totalFail = Object.values(summary).reduce((s: number, c: any) => s + (c?.fail || 0), 0)

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2"><FlaskConical className="size-5 text-primary" /> Testing zone</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Run batch tests or chat live with your agent to validate behavior.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => run(10)} disabled={running || mode !== 'batch'}>{running ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Play className="size-4 mr-2" />} 10 tests</Button>
          <Button onClick={() => run(50)} disabled={running || mode !== 'batch'}>{running ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Play className="size-4 mr-2" />} 50 tests</Button>
        </div>
      </div>

      {/* Progress overlay during batch run */}
      {progress && (
        <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
          <div className="flex items-center gap-3 mb-2">
            <Loader2 className="size-4 animate-spin text-primary" />
            <div className="flex-1">
              <div className="text-sm font-medium">Running batch tests…</div>
              <div className="text-xs text-muted-foreground">Test {progress.current} of {progress.total} · this takes a few minutes</div>
            </div>
            <span className="text-sm font-semibold text-primary">{Math.round((progress.current / progress.total) * 100)}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-primary/10 overflow-hidden">
            <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${(progress.current / progress.total) * 100}%` }} />
          </div>
        </div>
      )}

      {/* Mode toggle */}
      <div className="inline-flex rounded-lg border p-0.5 mt-3 bg-muted/40">
        <button onClick={() => setMode('batch')} className={cn('px-3 py-1.5 text-xs font-medium rounded-md transition flex items-center gap-1.5', mode === 'batch' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
          <FlaskConical className="size-3.5" /> Batch tests
        </button>
        <button onClick={() => setMode('live')} className={cn('px-3 py-1.5 text-xs font-medium rounded-md transition flex items-center gap-1.5', mode === 'live' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
          <MessageSquare className="size-3.5" /> Live chat
        </button>
      </div>

      {mode === 'live' && (
        <div className="mt-4">
          <LiveChat agentId={agentId} />
        </div>
      )}

      {mode === 'batch' && (<>

      {!active && tests.length === 0 && (
        <Card className="mt-5"><CardContent className="p-10 text-center">
          <div className="size-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-3"><FlaskConical className="size-6" /></div>
          <h3 className="text-lg font-semibold">No test runs yet</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">Run 10 or 50 tests to validate your agent against realistic customer scenarios. Every result shows the context used, sources, decision and a clear pass/review/fail verdict.</p>
        </CardContent></Card>
      )}

      {active && (
        <>
          {/* Summary */}
          <Card className="mt-5">
            <CardHeader className="pb-3"><CardTitle className="text-base">Test summary</CardTitle>
              <CardDescription className="text-xs">{active.batch} messages · {new Date(active.createdAt).toLocaleString()}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3 mb-4">
                <SummaryStat icon={CheckCircle2} label="Pass" value={totalPass} color="text-success" />
                <SummaryStat icon={AlertTriangle} label="Review" value={totalReview} color="text-warning" />
                <SummaryStat icon={XCircle} label="Fail" value={totalFail} color="text-destructive" />
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {Object.entries(summary).map(([cat, c]: [string, any]) => (
                  <div key={cat} className="rounded-lg border p-2.5">
                    <div className="text-xs font-medium mb-1.5">{CATEGORIES[cat]?.label ?? cat}</div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-success">{c.pass} pass</span>
                      <span className="text-warning">{c.review} review</span>
                      <span className="text-destructive">{c.fail} fail</span>
                    </div>
                  </div>
                ))}
              </div>
              {totalFail > 0 && (
                <div className="mt-4 rounded-lg border border-warning/30 bg-warning/5 p-3 flex items-start gap-2">
                  <AlertOctagon className="size-4 text-warning mt-0.5 shrink-0" />
                  <div className="text-xs">
                    <div className="font-medium text-warning">{totalFail} potential problem{totalFail > 1 ? 's' : ''}</div>
                    <div className="text-muted-foreground">Review the failed tests below. Each failure explains the problem and suggests a fix. Update your context or agent configuration, then re-run.</div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Results */}
          <div className="mt-4 space-y-2">
            {active.results.map((r, i) => <ResultRow key={r.id ?? i} r={r} index={i} />)}
          </div>
        </>
      )}

      {tests.length > 0 && (
        <Card className="mt-6">
          <CardHeader className="pb-3"><CardTitle className="text-base">Past runs</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {tests.slice(0, 8).map((t) => {
              const sm = typeof t.summary === 'string' ? safeSummary(t.summary) : (t.summary ?? {})
              const pPass = Object.values(sm).reduce((s: number, c: any) => s + (c?.pass || 0), 0)
              const pFail = Object.values(sm).reduce((s: number, c: any) => s + (c?.fail || 0), 0)
              return (
              <button key={t.id} onClick={() => setActive(t)} className={cn('w-full flex items-center gap-3 p-2.5 rounded-lg text-left hover:bg-muted/50', active?.id === t.id && 'bg-muted/60')}>
                <div className="size-8 rounded-lg bg-muted flex items-center justify-center text-xs font-semibold">{t.batch}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{new Date(t.createdAt).toLocaleString()}</div>
                  <div className="text-xs text-muted-foreground">{pPass} pass · {pFail} fail</div>
                </div>
              </button>
              )
            })}
          </CardContent>
        </Card>
      )}

      <div className="flex justify-between items-center mt-6 pt-4 border-t">
        <Button variant="ghost" onClick={() => setView('agent')}><Wand2 className="size-4 mr-2" /> Edit agent</Button>
        <Button onClick={() => setView('deploy')}>Continue to deploy <ArrowRight className="size-4 ml-2" /></Button>
      </div>
      </>)}
    </div>
  )
}

function ResultRow({ r, index }: { r: TestResult; index: number }) {
  const [open, setOpen] = useState(r.verdict !== 'pass')
  const verdictCfg = {
    pass: { icon: CheckCircle2, color: 'text-success', bg: 'bg-success/10', label: 'Pass' },
    review: { icon: AlertTriangle, color: 'text-warning', bg: 'bg-warning/10', label: 'Review' },
    fail: { icon: XCircle, color: 'text-destructive', bg: 'bg-destructive/10', label: 'Fail' },
  }[r.verdict]
  const cat = CATEGORIES[r.category] ?? { label: r.category, color: 'bg-muted text-muted-foreground' }
  const ctx = safe(r.contextUsed)
  const sources = safe(r.sourcesUsed)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className={cn('overflow-hidden', r.verdict === 'fail' && 'border-destructive/30')}>
        <CollapsibleTrigger asChild>
          <button className="w-full flex items-center gap-3 p-3.5 text-left hover:bg-muted/30 transition">
            <div className={cn('size-8 rounded-lg flex items-center justify-center shrink-0', verdictCfg.bg)}>
              <verdictCfg.icon className={cn('size-4', verdictCfg.color)} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="secondary" className={cn('text-[10px]', cat.color)}>{cat.label}</Badge>
                <span className="text-sm font-medium truncate">{r.customerMessage}</span>
              </div>
              <div className="text-xs text-muted-foreground mt-0.5 truncate">{r.aiAnswer?.slice(0, 90) || '(no response)'}</div>
            </div>
            <Badge variant="outline" className={cn('text-[10px] shrink-0', verdictCfg.color)}>{verdictCfg.label}</Badge>
            <ChevronDown className={cn('size-4 text-muted-foreground transition shrink-0', open && 'rotate-180')} />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="border-t bg-muted/20 p-4 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Customer asked</div>
                <div className="text-sm">{r.customerMessage}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Expected behavior</div>
                <div className="text-sm text-muted-foreground">{r.expected}</div>
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">AI answer</div>
              <div className="text-sm rounded-lg bg-background border p-3 leading-relaxed">{r.aiAnswer || '(empty)'}</div>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 flex items-center gap-1"><Database className="size-3" /> Context used</div>
                {ctx?.products?.length || ctx?.policies?.length || ctx?.rules?.length ? (
                  <ul className="text-xs space-y-0.5">
                    {ctx?.products?.map((p: string, i: number) => <li key={i}>• {p}</li>)}
                    {ctx?.policies?.map((p: string, i: number) => <li key={i}>• {p}</li>)}
                    {ctx?.rules?.map((p: string, i: number) => <li key={i}>• {p}</li>)}
                    {ctx?.conflicts?.length ? <li className="text-warning">⚠ {ctx.conflicts.join(', ')}</li> : null}
                  </ul>
                ) : <span className="text-xs text-muted-foreground">No specific context matched</span>}
              </div>
              <div>
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1 flex items-center gap-1"><Link2 className="size-3" /> Sources used</div>
                {sources?.length ? <ul className="text-xs space-y-0.5">{sources.map((s: any, i: number) => <li key={i}>• {s.name} <span className="text-muted-foreground">({s.type})</span></li>)}</ul> : <span className="text-xs text-muted-foreground">None</span>}
              </div>
              <div>
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Decision</div>
                <Badge variant="outline" className="capitalize text-[10px]">{r.decision ?? '—'}</Badge>
              </div>
            </div>
            {r.verdict !== 'pass' && r.explanation && (
              <div className={cn('rounded-lg border p-3', r.verdict === 'fail' ? 'border-destructive/30 bg-destructive/5' : 'border-warning/30 bg-warning/5')}>
                <div className={cn('text-xs font-semibold uppercase tracking-wide mb-1 flex items-center gap-1.5', r.verdict === 'fail' ? 'text-destructive' : 'text-warning')}>
                  {r.verdict === 'fail' ? <XCircle className="size-3.5" /> : <AlertTriangle className="size-3.5" />} {r.verdict === 'fail' ? 'Problem' : 'Needs review'}
                </div>
                <div className="text-sm">{r.explanation}</div>
                {r.verdict === 'fail' && <div className="text-xs text-muted-foreground mt-1.5">Recommended fix: review the relevant context or add an authoritative source, then re-run this test.</div>}
              </div>
            )}
          </div>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}

function SummaryStat({ icon: Icon, label, value, color }: { icon: any; label: string; value: number; color: string }) {
  return (
    <div className="rounded-lg border p-3 flex items-center gap-2.5">
      <div className={cn('size-9 rounded-lg flex items-center justify-center', color.replace('text-', 'bg-').replace('/10', '/10'))}><Icon className={cn('size-4', color)} /></div>
      <div><div className="text-xl font-semibold">{value}</div><div className="text-xs text-muted-foreground">{label}</div></div>
    </div>
  )
}
function safe(s: string | null | undefined): any { if (!s) return null; try { return JSON.parse(s) } catch { return null } }
function safeSummary(s: string): Record<string, { pass: number; review: number; fail: number }> {
  try { const p = JSON.parse(s); return (p && typeof p === 'object') ? p : {} } catch { return {} }
}
