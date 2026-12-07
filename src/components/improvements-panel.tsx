'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Loader2, Lightbulb, Sparkles, ArrowRight, RefreshCw, TrendingUp, AlertTriangle, MessageSquareWarning } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Recommendation {
  title: string
  description: string
  action: string
  area: 'products' | 'policies' | 'faqs' | 'rules' | 'sources'
  severity: 'info' | 'warning'
}

export function ImprovementsPanel({ compact = false }: { compact?: boolean }) {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [data, setData] = useState<{ recommendations: Recommendation[]; signals: any } | null>(null)
  const [loading, setLoading] = useState(true)

  async function load() {
    if (!wsId) return
    setLoading(true)
    try { setData(await api.improvements.get(wsId)) } catch { /* ignore */ } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  if (!wsId) return null
  if (loading) return (
    <Card><CardContent className="p-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Analyzing conversations and feedback…</CardContent></Card>
  )
  if (!data || data.recommendations.length === 0) {
    return (
      <Card><CardContent className="p-4 flex items-center gap-2 text-sm text-muted-foreground"><Sparkles className="size-4 text-success" /> No improvements needed right now. Your context looks healthy.</CardContent></Card>
    )
  }

  const areaTarget: Record<string, string> = { products: 'context', policies: 'context', faqs: 'context', rules: 'context', sources: 'context' }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2"><Lightbulb className="size-4 text-warning" /> Context improvement suggestions</CardTitle>
          <Button size="icon" variant="ghost" className="size-7" onClick={load}><RefreshCw className="size-3.5" /></Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {/* Signal summary */}
        {(data.signals.negativeFeedback > 0 || data.signals.escalations > 0) && (
          <div className="grid grid-cols-2 gap-2 mb-1">
            {data.signals.negativeFeedback > 0 && (
              <div className="rounded-lg border border-warning/20 bg-warning/5 p-2.5">
                <div className="flex items-center gap-1.5 text-xs text-warning font-medium"><MessageSquareWarning className="size-3.5" /> {data.signals.negativeFeedback} needs-improvement</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">marked by staff</div>
              </div>
            )}
            {data.signals.escalations > 0 && (
              <div className="rounded-lg border p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium"><ArrowRight className="size-3.5 text-violet-accent" /> {data.signals.escalations} escalations</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">to human support</div>
              </div>
            )}
          </div>
        )}
        {data.signals.topTopics?.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-1">
            {data.signals.topTopics.slice(0, 5).map((t: any) => (
              <span key={t.topic} className="text-[10px] rounded-full bg-muted px-2 py-0.5 text-muted-foreground capitalize">{t.topic} · {t.count}</span>
            ))}
          </div>
        )}

        {data.recommendations.slice(0, compact ? 2 : 5).map((r, i) => (
          <div key={i} className={cn('rounded-lg border p-3', r.severity === 'warning' ? 'border-warning/30 bg-warning/5' : '')}>
            <div className="flex items-start gap-2.5">
              <div className={cn('size-7 rounded-lg flex items-center justify-center shrink-0', r.severity === 'warning' ? 'bg-warning/15 text-warning' : 'bg-primary/10 text-primary')}>
                {r.severity === 'warning' ? <AlertTriangle className="size-3.5" /> : <TrendingUp className="size-3.5" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{r.title}</span>
                  <Badge variant="secondary" className="text-[9px] capitalize">{r.area}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{r.description}</p>
                <Button size="sm" variant="ghost" className="h-7 mt-1.5 px-2 text-xs" onClick={() => setView(areaTarget[r.area] as any)}>
                  {r.action} <ArrowRight className="size-3 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        ))}
        <p className="text-[10px] text-muted-foreground pt-1">Recommendations are generated from real conversations and feedback. The system never auto-modifies production rules — you approve every change.</p>
      </CardContent>
    </Card>
  )
}
