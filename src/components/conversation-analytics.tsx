'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, TrendingUp, ArrowUpRight, ArrowRight, CheckCircle2, AlertTriangle, BarChart3 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface AnalyticsData {
  total: number
  escalated: number
  resolved: number
  active: number
  humanHandled: number
  resolutionRate: number
  escalationRate: number
  topDecisions: Array<{ decision: string; count: number }>
  topTopics: Array<{ topic: string; count: number }>
}

export function ConversationAnalytics() {
  const wsId = useWorkspaceId()
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!wsId) return
    api.analytics.get(wsId).then(setData).catch(() => {}).finally(() => setLoading(false))
  }, [wsId])

  if (!wsId) return null
  if (loading) return (
    <Card><CardContent className="p-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading analytics…</CardContent></Card>
  )
  if (!data || data.total === 0) return null

  const maxTopic = Math.max(...data.topTopics.map((t) => t.count), 1)

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2"><BarChart3 className="size-4 text-primary" /> Conversation analytics</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Rate metrics */}
        <div className="grid grid-cols-2 gap-2">
          <Metric
            icon={CheckCircle2}
            label="Resolution rate"
            value={`${data.resolutionRate}%`}
            sub={`${data.resolved} resolved`}
            color="text-success"
          />
          <Metric
            icon={AlertTriangle}
            label="Escalation rate"
            value={`${data.escalationRate}%`}
            sub={`${data.escalated} escalated`}
            color="text-warning"
          />
        </div>

        {/* Top topics */}
        {data.topTopics.length > 0 && (
          <div>
            <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-2 flex items-center gap-1"><TrendingUp className="size-3" /> Top topics discussed</div>
            <div className="space-y-1.5">
              {data.topTopics.map((t) => (
                <div key={t.topic} className="flex items-center gap-2">
                  <span className="text-xs capitalize w-24 truncate text-muted-foreground">{t.topic}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary/70 rounded-full transition-all" style={{ width: `${(t.count / maxTopic) * 100}%` }} />
                  </div>
                  <span className="text-[10px] text-muted-foreground w-6 text-right">{t.count}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Decision distribution */}
        {data.topDecisions.length > 0 && (
          <div>
            <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-2">Agent decisions</div>
            <div className="flex flex-wrap gap-1.5">
              {data.topDecisions.map((d) => (
                <span key={d.decision} className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium',
                  d.decision === 'answer' && 'bg-success/15 text-success',
                  d.decision === 'escalate' && 'bg-warning/15 text-warning',
                  d.decision === 'uncertain' && 'bg-violet-accent/15 text-violet-accent',
                  d.decision === 'refuse' && 'bg-destructive/10 text-destructive',
                  !['answer', 'escalate', 'uncertain', 'refuse'].includes(d.decision) && 'bg-muted text-muted-foreground'
                )}>
                  {d.decision} · {d.count}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 text-[10px] text-muted-foreground pt-1 border-t">
          <ArrowRight className="size-3" />
          <span>{data.total} total · {data.active} active · {data.humanHandled} human-handled</span>
        </div>
      </CardContent>
    </Card>
  )
}

function Metric({ icon: Icon, label, value, sub, color }: { icon: any; label: string; value: string; sub: string; color: string }) {
  return (
    <div className="rounded-lg border p-2.5">
      <div className="flex items-center gap-1.5 mb-1">
        <Icon className={cn('size-3', color)} />
        <span className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</span>
      </div>
      <div className={cn('text-lg font-semibold', color)}>{value}</div>
      <div className="text-[10px] text-muted-foreground">{sub}</div>
    </div>
  )
}
