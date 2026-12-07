'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Loader2, CheckCircle2, Circle, ArrowRight, Rocket, Sparkles, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Step {
  id: string
  label: string
  description: string
  done: boolean
  target: string
  progress: number
  total: number
}

export function OnboardingChecklist() {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [data, setData] = useState<{ steps: Step[]; completed: number; total: number; percent: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const [dismissed, setDismissed] = useState(false)

  async function load() {
    if (!wsId) return
    setLoading(true)
    try { setData(await api.onboarding.get(wsId)) } catch { /* ignore */ } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  if (dismissed || !wsId) return null
  if (loading) return null
  if (!data) return null
  // Hide when fully complete
  if (data.completed === data.total) return null

  const nextStep = data.steps.find((s) => !s.done)

  return (
    <Card className="mb-6 card-gradient-border">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Rocket className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base">Get started</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">{data.completed} of {data.total} steps complete</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-[10px]">{data.percent}%</Badge>
            <Button size="icon" variant="ghost" className="size-7" onClick={() => setDismissed(true)} aria-label="Dismiss">
              <X className="size-3.5" />
            </Button>
          </div>
        </div>
        <Progress value={data.percent} className="h-1.5 mt-2" />
      </CardHeader>
      <CardContent className="pt-0">
        <div className="grid sm:grid-cols-2 gap-2">
          {data.steps.map((s, i) => (
            <button
              key={s.id}
              onClick={() => setView(s.target as any)}
              style={{ animationDelay: `${i * 40}ms` }}
              className={cn(
                'stagger-in flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition hover:bg-muted/40',
                s.done && 'opacity-60',
                nextStep?.id === s.id && 'border-primary/40 bg-primary/5'
              )}
            >
              {s.done ? (
                <CheckCircle2 className="size-4 text-success shrink-0 mt-0.5" />
              ) : (
                <Circle className={cn('size-4 shrink-0 mt-0.5', nextStep?.id === s.id ? 'text-primary' : 'text-muted-foreground/40')} />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium flex items-center gap-1.5">
                  {s.label}
                  {nextStep?.id === s.id && <span className="text-[9px] text-primary font-semibold uppercase tracking-wide">Next</span>}
                </div>
                <div className="text-[11px] text-muted-foreground">{s.description}</div>
              </div>
              <ArrowRight className="size-3 text-muted-foreground shrink-0 mt-1" />
            </button>
          ))}
        </div>
        {nextStep && (
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="size-3 text-primary" />
            <span>Next: <span className="font-medium text-foreground">{nextStep.label}</span></span>
            <Button size="sm" variant="ghost" className="h-6 ml-auto px-2 text-xs" onClick={() => setView(nextStep.target as any)}>
              Go <ArrowRight className="size-3 ml-0.5" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
