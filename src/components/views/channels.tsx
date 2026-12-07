'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import {
  Facebook, MessageCircle, Send, Globe, Zap, Check, Loader2, Rocket, Clock,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Agent, Deployment } from '@/lib/types'

/* ------------------------------------------------------------------ *
 * Channels — HONEST status only.
 *
 * Real today: the Website Widget (embeddable, published, actually
 * answers customers through the real AI pipeline).
 *
 * Facebook Messenger / WhatsApp / Telegram / Discord are NOT built yet.
 * They are shown as "Planned" — with no connect button, because there
 * is no working integration behind it. We never show a fake
 * "Connected" state.
 * ------------------------------------------------------------------ */

const PLANNED_CHANNELS = [
  {
    type: 'facebook',
    name: 'Facebook Messenger',
    description: 'Answer your Facebook Page messages with AI',
    icon: Facebook,
    color: '#1877F2',
    bg: 'bg-blue-50',
  },
  {
    type: 'whatsapp',
    name: 'WhatsApp Business',
    description: 'Answer WhatsApp messages with AI',
    icon: MessageCircle,
    color: '#25D366',
    bg: 'bg-green-50',
  },
  {
    type: 'telegram',
    name: 'Telegram',
    description: 'Connect a Telegram bot to answer messages',
    icon: Send,
    color: '#0088CC',
    bg: 'bg-cyan-50',
  },
  {
    type: 'discord',
    name: 'Discord',
    description: 'Answer in your Discord server channels',
    icon: Globe,
    color: '#5865F2',
    bg: 'bg-indigo-50',
  },
] as const

export function ChannelsView() {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [agent, setAgent] = useState<Agent | null>(null)
  const [deployment, setDeployment] = useState<Deployment | null>(null)
  const [loading, setLoading] = useState(true)

  async function load() {
    if (!wsId) return
    setLoading(true)
    try {
      const [a, d] = await Promise.all([api.agent.get(wsId), api.deploy.list(wsId)])
      setAgent(a.agent)
      setDeployment(d.deployments.find((x) => x.status === 'published') ?? d.deployments[0] ?? null)
    } catch { /* ignore */ } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  if (!wsId) return null

  const widgetLive = !!deployment && deployment.status === 'published' && !!agent && agent.status === 'published'

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="mb-1">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
          <Zap className="size-5 text-primary" /> Channels
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">Where your AI agent talks to customers. Only channels that actually work are shown as available.</p>
      </div>

      {loading && (
        <div className="mt-6 flex items-center justify-center text-muted-foreground py-10">
          <Loader2 className="size-5 animate-spin mr-2" /> Loading channels…
        </div>
      )}

      {!loading && (
        <>
          {/* The real channel: Website Widget */}
          <div className="mt-4">
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <span className="size-1.5 rounded-full bg-success" />
              <span className="text-xs font-semibold uppercase tracking-wide text-success">Live now</span>
            </div>
            <Card className={cn('hover-lift transition', widgetLive && 'ring-1 ring-success/30')}>
              <CardContent className="p-4">
                <div className="flex items-start gap-3 mb-3">
                  <div className="size-11 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Globe className="size-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium">Website Widget</span>
                      {widgetLive ? (
                        <Badge className="text-[9px] gap-1 bg-success/15 text-success border-0">
                          <Check className="size-2.5" /> Live
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[9px]">Not published</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      An embeddable chat widget for any website — HTML, WordPress, Shopify, React. Answers customers with your business context through the real AI pipeline.
                    </p>
                  </div>
                </div>
                {widgetLive ? (
                  <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs text-muted-foreground">Public key</span>
                      <code className="text-[11px] font-mono bg-muted px-1.5 py-0.5 rounded">{deployment!.publicKey.slice(0, 18)}…</code>
                    </div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs text-muted-foreground">Widget name</span>
                      <span className="text-xs font-medium">{deployment!.widgetName}</span>
                    </div>
                    <div className="pt-1.5 flex gap-2 flex-wrap">
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setView('deploy')}>
                        <Rocket className="size-3.5 mr-1.5" /> Manage & install
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setView('conversations')}>
                        View conversations
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs text-muted-foreground">Publish your agent and widget to go live.</span>
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setView('deploy')}>
                      Go to Deploy <Rocket className="size-3.5 ml-1.5" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Planned channels — honest "coming soon", no fake connect */}
          <div className="mt-6">
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <Clock className="size-3.5 text-muted-foreground" />
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Planned — not available yet</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {PLANNED_CHANNELS.map((ch) => {
                const Icon = ch.icon
                return (
                  <Card key={ch.type} className="opacity-80">
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <div className={cn('size-11 rounded-xl flex items-center justify-center shrink-0', ch.bg)} style={{ color: ch.color }}>
                          <Icon className="size-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">{ch.name}</span>
                            <Badge variant="secondary" className="text-[9px] gap-1">
                              <Clock className="size-2.5" /> Planned
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{ch.description}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
            <p className="mt-3 text-xs text-muted-foreground px-1">
              These integrations are not built yet — there is no working connection behind them, so they cannot be enabled.
              The Website Widget above is the fully working channel today.
            </p>
          </div>
        </>
      )}
    </div>
  )
}
