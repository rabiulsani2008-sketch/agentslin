'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { ContextHealth } from '@/lib/types'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { HeartPulse, Package, FileText, HelpCircle, ShieldCheck, Database, AlertTriangle, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export function ContextHealthWidget() {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [health, setHealth] = useState<ContextHealth | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!wsId) return
    api.context.get(wsId).then((d) => setHealth(d.health)).catch(() => {}).finally(() => setLoading(false))
  }, [wsId])

  if (!wsId) return null

  const items = [
    { icon: Package, label: 'Products', count: health?.counts.products ?? 0, ok: (health?.counts.products ?? 0) > 0, target: 'context' },
    { icon: FileText, label: 'Policies', count: health?.counts.policies ?? 0, ok: (health?.counts.policies ?? 0) >= 3, target: 'context' },
    { icon: HelpCircle, label: 'FAQs', count: health?.counts.faqs ?? 0, ok: (health?.counts.faqs ?? 0) > 0, target: 'context' },
    { icon: ShieldCheck, label: 'Rules', count: health?.counts.rules ?? 0, ok: (health?.counts.rules ?? 0) > 0, target: 'context' },
    { icon: Database, label: 'Sources', count: health?.counts.sources ?? 0, ok: (health?.counts.sources ?? 0) > 0, target: 'context' },
    { icon: AlertTriangle, label: 'Conflicts', count: health?.counts.conflicts ?? 0, ok: (health?.counts.conflicts ?? 0) === 0, warn: (health?.counts.conflicts ?? 0) > 0, target: 'context' },
  ]

  return (
    <Card className="hover-lift transition cursor-pointer" onClick={() => setView('context')}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={cn('size-7 rounded-lg flex items-center justify-center', health?.ready ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>
              <HeartPulse className="size-3.5" />
            </div>
            <div>
              <div className="text-sm font-medium">Context health</div>
              <div className="text-[10px] text-muted-foreground">Structured readiness</div>
            </div>
          </div>
          <div className="text-right">
            {loading ? (
              <div className="h-6 w-12 rounded shimmer" />
            ) : (
              <div className={cn('text-lg font-semibold', health?.ready ? 'text-success' : 'text-warning')}>{health?.percent ?? 0}%</div>
            )}
          </div>
        </div>

        {!loading && (
          <Progress value={health?.percent ?? 0} className="h-1.5 mb-3" />
        )}

        <div className="grid grid-cols-3 gap-2">
          {items.map((it) => {
            const Icon = it.icon
            return (
              <div key={it.label} className="flex items-center gap-1.5 rounded-md bg-muted/40 px-2 py-1.5">
                <Icon className={cn('size-3', it.warn ? 'text-warning' : it.ok ? 'text-success' : 'text-muted-foreground/50')} />
                <span className="text-[10px] text-muted-foreground truncate flex-1">{it.label}</span>
                <span className={cn('text-[10px] font-medium', it.warn ? 'text-warning' : it.ok ? 'text-success' : 'text-muted-foreground')}>{it.count}</span>
              </div>
            )
          })}
        </div>

        {!loading && health && health.issues.length > 0 && (
          <div className="mt-3 pt-3 border-t flex items-center gap-2 text-xs">
            <AlertTriangle className="size-3 text-warning shrink-0" />
            <span className="text-muted-foreground flex-1 truncate">{health.issues[0].message}</span>
            <ArrowRight className="size-3 text-muted-foreground shrink-0" />
          </div>
        )}
      </CardContent>
    </Card>
  )
}
