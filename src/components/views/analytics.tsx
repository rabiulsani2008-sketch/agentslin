'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Loader2, TrendingUp, TrendingDown, MessageSquare, Bot, AlertOctagon, DollarSign, Clock, Users, Activity, CheckCircle2, ArrowUpRight, ArrowDownRight } from 'lucide-react'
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

interface UsageData {
  summary: { totalMessages: number; testMessages: number; liveMessages: number; escalations: number; totalCost: number; tokensIn: number; tokensOut: number }
  daily: { date: string; messages: number; cost: number }[]
}

export function AnalyticsView() {
  const wsId = useWorkspaceId()
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [usage, setUsage] = useState<UsageData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!wsId) return
    Promise.all([
      api.analytics.get(wsId).catch(() => null),
      api.usage.get(wsId).catch(() => null),
    ]).then(([a, u]) => {
      if (a) setAnalytics(a)
      if (u) setUsage(u)
      setLoading(false)
    })
  }, [wsId])

  if (!wsId) return null
  if (loading) return (
    <div className="p-8 flex items-center justify-center text-muted-foreground">
      <Loader2 className="size-5 animate-spin mr-2" /> Loading analytics…
    </div>
  )

  const maxDaily = Math.max(...(usage?.daily.map(d => d.messages) || [1]), 1)
  const maxTopic = Math.max(...(analytics?.topTopics.map(t => t.count) || [1]), 1)

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: 'var(--font-inter), sans-serif', letterSpacing: '-0.02em' }}>
          Analytics
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Monitor your AI agent performance, costs, and customer conversations.</p>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KPICard
          icon={MessageSquare}
          label="Total Messages"
          value={usage?.summary.totalMessages ?? 0}
          subvalue={`${usage?.summary.liveMessages ?? 0} live · ${usage?.summary.testMessages ?? 0} test`}
          trend={null}
          color="text-primary"
          bgColor="bg-primary/10"
        />
        <KPICard
          icon={CheckCircle2}
          label="Resolution Rate"
          value={`${analytics?.resolutionRate ?? 0}%`}
          subvalue={`${analytics?.resolved ?? 0} resolved`}
          trend={analytics && analytics.resolutionRate > 50 ? 'up' : 'down'}
          color="text-success"
          bgColor="bg-success/10"
        />
        <KPICard
          icon={AlertOctagon}
          label="Escalation Rate"
          value={`${analytics?.escalationRate ?? 0}%`}
          subvalue={`${analytics?.escalated ?? 0} escalated`}
          trend={analytics && analytics.escalationRate < 20 ? 'up' : 'down'}
          color="text-warning"
          bgColor="bg-warning/10"
        />
        <KPICard
          icon={DollarSign}
          label="AI Cost (Month)"
          value={`$${(usage?.summary.totalCost ?? 0).toFixed(4)}`}
          subvalue={`${((usage?.summary.tokensIn ?? 0) + (usage?.summary.tokensOut ?? 0)).toLocaleString()} tokens`}
          trend={null}
          color="text-violet-accent"
          bgColor="bg-violet-accent/10"
        />
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        {/* Message Volume Chart (2/3 width) */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Message Volume — Last 14 Days</CardTitle>
              <Badge variant="secondary" className="text-[10px]">{usage?.summary.totalMessages ?? 0} total</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {/* Bar chart */}
            <div className="flex items-end gap-1 h-48 mt-2">
              {usage?.daily.map((d, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
                  <div className="w-full rounded-t-md bg-primary/70 hover:bg-primary transition-all relative" style={{ height: `${(d.messages / maxDaily) * 100}%`, minHeight: d.messages > 0 ? '4px' : '2px' }}>
                    <div className="absolute -top-7 left-1/2 -translate-x-1/2 text-[9px] bg-foreground text-background px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition whitespace-nowrap">
                      {d.messages} · ${d.cost.toFixed(4)}
                    </div>
                  </div>
                  <span className="text-[8px] text-muted-foreground">{d.date.slice(5)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Decision Distribution (1/3 width) */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Agent Decisions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 mt-2">
              {analytics?.topDecisions.map((d, i) => {
                const total = analytics.topDecisions.reduce((s, x) => s + x.count, 0) || 1
                const pct = Math.round((d.count / total) * 100)
                return (
                  <div key={i}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={cn('text-xs font-medium capitalize', d.decision === 'answer' ? 'text-success' : d.decision === 'escalate' ? 'text-warning' : 'text-violet-accent')}>
                        {d.decision}
                      </span>
                      <span className="text-xs text-muted-foreground">{d.count} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className={cn('h-full rounded-full transition-all', d.decision === 'answer' ? 'bg-success' : d.decision === 'escalate' ? 'bg-warning' : 'bg-violet-accent')} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
              {(!analytics?.topDecisions.length) && <div className="text-xs text-muted-foreground text-center py-4">No data yet</div>}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row — Topics + Details */}
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Top Topics */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2"><TrendingUp className="size-4 text-primary" /> Top Topics Discussed</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics?.topTopics.length ? (
              <div className="space-y-2.5 mt-2">
                {analytics.topTopics.map((t, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs capitalize w-28 truncate text-muted-foreground">{t.topic}</span>
                    <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-primary/60 rounded-full" style={{ width: `${(t.count / maxTopic) * 100}%` }} />
                    </div>
                    <span className="text-xs font-medium w-8 text-right">{t.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground text-center py-4">No topics detected yet</div>
            )}
          </CardContent>
        </Card>

        {/* System Stats */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2"><Activity className="size-4 text-primary" /> System Statistics</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 mt-2">
              <StatBox icon={MessageSquare} label="Total Conversations" value={analytics?.total ?? 0} />
              <StatBox icon={Bot} label="AI Handled" value={(analytics?.total ?? 0) - (analytics?.humanHandled ?? 0)} />
              <StatBox icon={Users} label="Human Handled" value={analytics?.humanHandled ?? 0} />
              <StatBox icon={Clock} label="Active Now" value={analytics?.active ?? 0} />
              <StatBox icon={TrendingUp} label="Tokens In" value={(usage?.summary.tokensIn ?? 0).toLocaleString()} />
              <StatBox icon={TrendingDown} label="Tokens Out" value={(usage?.summary.tokensOut ?? 0).toLocaleString()} />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function KPICard({ icon: Icon, label, value, subvalue, trend, color, bgColor }: {
  icon: any; label: string; value: string | number; subvalue: string; trend: 'up' | 'down' | null; color: string; bgColor: string
}) {
  return (
    <Card className="hover-lift">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <div className={cn('size-9 rounded-lg flex items-center justify-center', bgColor)}>
            <Icon className={cn('size-4', color)} />
          </div>
          {trend && (
            <div className={cn('flex items-center gap-0.5 text-[10px] font-medium', trend === 'up' ? 'text-success' : 'text-destructive')}>
              {trend === 'up' ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
              {trend === 'up' ? 'Good' : 'Watch'}
            </div>
          )}
        </div>
        <div className="text-2xl font-bold tracking-tight">{value}</div>
        <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
        <div className="text-[10px] text-muted-foreground/70 mt-0.5">{subvalue}</div>
      </CardContent>
    </Card>
  )
}

function StatBox({ icon: Icon, label, value }: { icon: any; label: string; value: string | number }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="flex items-center gap-1.5 mb-1">
        <Icon className="size-3 text-muted-foreground" />
        <span className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</span>
      </div>
      <div className="text-lg font-semibold">{value}</div>
    </div>
  )
}
