'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { UsageSummary } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Loader2, MessageSquare, Coins, Bot, AlertOctagon, Activity, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'

export function UsageView() {
  const wsId = useWorkspaceId()
  const [data, setData] = useState<UsageSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!wsId) return
    api.usage.get(wsId).then(setData).catch(() => {}).finally(() => setLoading(false))
  }, [wsId])

  if (!wsId) return null
  if (loading) return <div className="p-8 flex items-center justify-center text-muted-foreground"><Loader2 className="size-5 animate-spin mr-2" /> Loading usage…</div>
  if (!data) return null

  const maxMsgs = Math.max(...data.daily.map((d) => d.messages), 1)

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="mb-1">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2"><Activity className="size-5 text-primary" /> Usage</h1>
        <p className="text-sm text-muted-foreground mt-0.5">This month&apos;s AI usage and estimated cost. Backend accounting is in place from day one.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        <StatCard icon={MessageSquare} label="Total messages" value={data.summary.totalMessages.toLocaleString()} color="text-primary" />
        <StatCard icon={Bot} label="Live messages" value={data.summary.liveMessages.toLocaleString()} color="text-success" />
        <StatCard icon={AlertOctagon} label="Escalations" value={data.summary.escalations.toLocaleString()} color="text-warning" />
        <StatCard icon={Coins} label="Est. AI cost" value={`$${data.summary.totalCost.toFixed(4)}`} color="text-violet-accent" />
      </div>

      <Card className="mt-4">
        <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><TrendingUp className="size-4 text-primary" /> Last 14 days</CardTitle>
          <CardDescription className="text-xs">Messages per day</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-1 h-40">
            {data.daily.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1 group">
                <div className="w-full rounded-t bg-primary/80 hover:bg-primary transition-all relative" style={{ height: `${(d.messages / maxMsgs) * 100}%`, minHeight: d.messages > 0 ? '4px' : '2px' }}>
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] bg-foreground text-background px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition whitespace-nowrap">{d.messages} msgs · ${d.cost.toFixed(3)}</div>
                </div>
                <div className="text-[9px] text-muted-foreground">{d.date.slice(5)}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground mb-2">Tokens this month</div>
          <div className="grid grid-cols-2 gap-3">
            <div><div className="text-lg font-semibold">{data.summary.tokensIn.toLocaleString()}</div><div className="text-xs text-muted-foreground">Input</div></div>
            <div><div className="text-lg font-semibold">{data.summary.tokensOut.toLocaleString()}</div><div className="text-xs text-muted-foreground">Output</div></div>
          </div>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <div className="text-xs text-muted-foreground mb-2">Test vs live</div>
          <div className="grid grid-cols-2 gap-3">
            <div><div className="text-lg font-semibold">{data.summary.testMessages.toLocaleString()}</div><div className="text-xs text-muted-foreground">Test messages</div></div>
            <div><div className="text-lg font-semibold">{data.summary.liveMessages.toLocaleString()}</div><div className="text-xs text-muted-foreground">Live messages</div></div>
          </div>
        </CardContent></Card>
      </div>

      <div className="mt-4 rounded-xl border bg-muted/30 p-4 text-xs text-muted-foreground">
        Usage is tracked per workspace for every AI request, including model, token counts and estimated cost. Billing is intentionally simple for the MVP — accounting exists in the backend from day one.
      </div>
    </div>
  )
}

function StatCard({ icon: Icon, label, value, color }: { icon: any; label: string; value: string; color: string }) {
  return (
    <Card><CardContent className="p-4">
      <div className={cn('size-8 rounded-lg flex items-center justify-center mb-2', color.replace('text-', 'bg-').replace(/\/\d+/, '/10'))}><Icon className={cn('size-4', color)} /></div>
      <div className="text-xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </CardContent></Card>
  )
}
