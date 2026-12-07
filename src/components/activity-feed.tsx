'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Bot, MessagesSquare, FlaskConical, Rocket, Database, Users, MessageSquareWarning, Activity as ActivityIcon, Loader2, RefreshCw,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface ActivityItem {
  id: string
  type: 'agent' | 'conversation' | 'test' | 'context' | 'deploy' | 'feedback' | 'team'
  action: string
  title: string
  description?: string
  actor?: string
  createdAt: string
}

const TYPE_CONFIG: Record<string, { icon: any; color: string; bg: string }> = {
  agent: { icon: Bot, color: 'text-primary', bg: 'bg-primary/10' },
  conversation: { icon: MessagesSquare, color: 'text-warning', bg: 'bg-warning/15' },
  test: { icon: FlaskConical, color: 'text-violet-accent', bg: 'bg-violet-accent/15' },
  context: { icon: Database, color: 'text-success', bg: 'bg-success/15' },
  deploy: { icon: Rocket, color: 'text-primary', bg: 'bg-primary/10' },
  feedback: { icon: MessageSquareWarning, color: 'text-warning', bg: 'bg-warning/15' },
  team: { icon: Users, color: 'text-muted-foreground', bg: 'bg-muted' },
}

export function ActivityFeed() {
  const wsId = useWorkspaceId()
  const [items, setItems] = useState<ActivityItem[]>([])
  const [loading, setLoading] = useState(true)

  async function load() {
    if (!wsId) return
    setLoading(true)
    try {
      const d = await api.activity.get(wsId)
      setItems(d.activity)
    } catch { /* ignore */ } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2"><ActivityIcon className="size-4 text-primary" /> Recent activity</CardTitle>
          <Button size="icon" variant="ghost" className="size-7" onClick={load}><RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /></Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading && items.length === 0 ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-10 rounded-lg skeleton" />)}
          </div>
        ) : items.length === 0 ? (
          <div className="text-sm text-muted-foreground text-center py-6">No recent activity yet.</div>
        ) : (
          <div className="relative">
            {/* Timeline line */}
            <div className="absolute left-[15px] top-2 bottom-2 w-px bg-border" />
            <div className="space-y-1">
              {items.map((item, i) => {
                const cfg = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.team
                const Icon = cfg.icon
                return (
                  <div key={item.id} className="relative flex items-start gap-3 p-1.5 rounded-md hover:bg-muted/30 transition" style={{ animationDelay: `${i * 30}ms` }}>
                    <div className={cn('relative z-10 size-7 rounded-full flex items-center justify-center shrink-0 ring-2 ring-background', cfg.bg)}>
                      <Icon className={cn('size-3', cfg.color)} />
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                      <div className="text-xs font-medium truncate">{item.title}</div>
                      {item.description && <div className="text-[10px] text-muted-foreground truncate">{item.description}</div>}
                      <div className="text-[10px] text-muted-foreground/70 flex items-center gap-1.5 mt-0.5">
                        {item.actor && <span>{item.actor}</span>}
                        <span>·</span>
                        <span>{timeAgo(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function timeAgo(d: string) {
  const diff = Date.now() - new Date(d).getTime()
  const s = Math.floor(diff / 1000); if (s < 60) return 'just now'
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}
