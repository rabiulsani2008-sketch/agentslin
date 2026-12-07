'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Popover, PopoverContent, PopoverTrigger,
} from '@/components/ui/popover'
import { Bell, AlertTriangle, MessageSquareWarning, Database, ArrowRight, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Notification {
  id: string
  type: 'escalation' | 'context' | 'feedback'
  severity: 'warning' | 'info'
  title: string
  description: string
  target: string
  targetId?: string
  createdAt: string
}

const ICONS = {
  escalation: AlertTriangle,
  context: Database,
  feedback: MessageSquareWarning,
}

const COLORS = {
  escalation: 'text-warning bg-warning/15',
  context: 'text-primary bg-primary/10',
  feedback: 'text-violet-accent bg-violet-accent/15',
}

export function NotificationBell() {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)

  async function load() {
    if (!wsId) return
    setLoading(true)
    try {
      const d = await api.notifications.get(wsId)
      setNotifications(d.notifications)
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  // Poll every 30s for new notifications
  useEffect(() => {
    load()
    const interval = setInterval(load, 30000)
    return () => clearInterval(interval)
  }, [wsId])

  const count = notifications.length

  const handleClick = (n: Notification) => {
    setView(n.target as any)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 relative"
          aria-label={`Notifications${count > 0 ? ` (${count} unread)` : ''}`}
          title="Notifications"
        >
          <Bell className="size-4" />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center">
              {count > 9 ? '9+' : count}
            </span>
          )}
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 size-3 rounded-full bg-primary/40 animate-ping" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="px-3 py-2.5 border-b flex items-center justify-between">
          <span className="text-sm font-semibold">Notifications</span>
          {count > 0 ? (
            <Badge variant="secondary" className="text-[10px]">{count} need attention</Badge>
          ) : (
            <span className="text-[10px] text-muted-foreground flex items-center gap-1"><CheckCircle2 className="size-3 text-success" /> All clear</span>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto scroll-thin">
          {loading && notifications.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">Loading…</div>
          ) : count === 0 ? (
            <div className="p-6 text-center">
              <CheckCircle2 className="size-8 mx-auto text-success/60 mb-2" />
              <div className="text-sm font-medium">You&apos;re all caught up</div>
              <div className="text-xs text-muted-foreground mt-0.5">No escalations or issues needing attention.</div>
            </div>
          ) : (
            notifications.map((n) => {
              const Icon = ICONS[n.type] ?? Bell
              return (
                <button
                  key={n.id}
                  onClick={() => handleClick(n)}
                  className="w-full flex items-start gap-2.5 p-3 border-b last:border-0 hover:bg-muted/40 transition text-left"
                >
                  <div className={cn('size-7 rounded-lg flex items-center justify-center shrink-0', COLORS[n.type])}>
                    <Icon className="size-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium truncate">{n.title}</div>
                    <div className="text-[11px] text-muted-foreground line-clamp-2">{n.description}</div>
                  </div>
                  <ArrowRight className="size-3 text-muted-foreground shrink-0 mt-1" />
                </button>
              )
            })
          )}
        </div>
        {count > 0 && (
          <div className="p-2 border-t">
            <Button variant="ghost" size="sm" className="w-full text-xs h-8" onClick={() => { load() }}>
              Refresh
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
