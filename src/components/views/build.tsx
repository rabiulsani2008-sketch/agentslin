'use client'

import { useEffect, useRef, useState } from 'react'
import { useApp, useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { DiscoveredRequirements, AgentPlan } from '@/lib/types-shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { VoiceOrb } from '@/components/voice-orb'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import {
  ArrowRight, Check, Loader2, Bot, Database, ShieldCheck, Sparkles,
  MessagesSquare, ListChecks, Wand2, Send, RotateCcw,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
  options?: string[]
  multiSelect?: boolean
  field?: string
  inputType?: 'text' | 'choice' | 'multichoice' | 'none'
}

const INITIAL_REQ: DiscoveredRequirements = { goals: [], informationSources: [], languages: 'en' }

const STEPS = [
  { id: 'goals', label: 'Goals' },
  { id: 'sources', label: 'Information' },
  { id: 'capabilities', label: 'Capabilities' },
  { id: 'business', label: 'Business' },
  { id: 'languages', label: 'Languages' },
  { id: 'plan', label: 'Agent plan' },
]

export function BuildView() {
  const wsId = useWorkspaceId()
  const { setView, currentWorkspace } = useApp()
  const [requirements, setRequirements] = useState<DiscoveredRequirements>(INITIAL_REQ)
  const [turns, setTurns] = useState<ChatTurn[]>([
    { role: 'assistant', content: `Hi! I'll help you build a support agent for ${currentWorkspace?.name ?? 'your business'}. Tell me what you want your AI to handle — in your own words.` },
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [plan, setPlan] = useState<AgentPlan | null>(null)
  const [selectedOptions, setSelectedOptions] = useState<string[]>([])
  const [pendingQuestion, setPendingQuestion] = useState<any>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const seededRef = useRef(false)

  useEffect(() => {
    const prompt = sessionStorage.getItem('rf:buildPrompt')
    if (prompt && !seededRef.current && wsId) {
      seededRef.current = true
      sessionStorage.removeItem('rf:buildPrompt')
      setInput(prompt)
      // auto-submit
      setTimeout(() => submitText(prompt), 200)
    }
  }, [wsId])

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }) }, [turns, busy])

  async function submitText(text?: string) {
    const msg = (text ?? input).trim()
    if (!msg || !wsId || busy) return
    setBusy(true)
    setInput('')
    setTurns((t) => [...t, { role: 'user', content: msg }])
    try {
      const res = await api.builder.parse(wsId, msg, requirements) as any
      setRequirements(res.requirements)
      if (res.next) {
        const q = res.next
        setTurns((t) => [...t, {
          role: 'assistant',
          content: q.question,
          options: q.options,
          multiSelect: q.multiSelect,
          field: q.field,
          inputType: q.inputType,
        }])
        setPendingQuestion(q)
        setSelectedOptions([])
      } else if (res.plan) {
        setPlan(res.plan)
        setTurns((t) => [...t, { role: 'assistant', content: 'I have enough to generate your agent plan. Review it on the right, then generate the agent.' }])
        setPendingQuestion(null)
      }
    } catch (e: any) {
      toast.error(e.message || 'Could not process')
      setTurns((t) => [...t, { role: 'assistant', content: 'Sorry, I ran into an issue. Please try again.' }])
    } finally {
      setBusy(false)
    }
  }

  async function answer(value: string | string[]) {
    if (!wsId || !pendingQuestion) return
    setBusy(true)
    const vals = Array.isArray(value) ? value : [value]
    if (pendingQuestion.inputType === 'multichoice' && selectedOptions.length === 0) {
      toast.error('Select at least one option')
      setBusy(false)
      return
    }
    const finalValue = pendingQuestion.inputType === 'multichoice' ? selectedOptions : value
    // display the user's answer
    const display = Array.isArray(finalValue) ? finalValue.join(', ') : String(finalValue)
    setTurns((t) => [...t, { role: 'user', content: display }])
    try {
      const res = await api.builder.answer(wsId, { current: requirements, field: pendingQuestion.field, value: finalValue, multiSelect: pendingQuestion.multiSelect }) as any
      setRequirements(res.requirements)
      setPendingQuestion(res.next)
      setSelectedOptions([])
      if (res.next) {
        setTurns((t) => [...t, {
          role: 'assistant', content: res.next.question,
          options: res.next.options, multiSelect: res.next.multiSelect,
          field: res.next.field, inputType: res.next.inputType,
        }])
      } else if (res.plan) {
        setPlan(res.plan)
        setTurns((t) => [...t, { role: 'assistant', content: 'Perfect — I have what I need. Your agent plan is ready on the right. Generate the agent when you\'re happy.' }])
      }
    } catch (e: any) {
      toast.error(e.message || 'Could not process')
    } finally {
      setBusy(false)
    }
  }

  function toggleOption(opt: string) {
    setSelectedOptions((s) => s.includes(opt) ? s.filter((x) => x !== opt) : [...s, opt])
  }

  async function generateAgent() {
    if (!wsId) return
    setBusy(true)
    try {
      await api.agent.generate(wsId, { requirements, plan })
      toast.success('Agent generated!')
      setView('agent')
    } catch (e: any) {
      toast.error(e.message || 'Could not generate agent')
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setRequirements(INITIAL_REQ)
    setPlan(null)
    setPendingQuestion(null)
    setTurns([{ role: 'assistant', content: 'Let\'s start over. What do you want your AI to handle?' }])
  }

  const currentStep = (() => {
    if (plan) return 'plan'
    if (!requirements.goals.length) return 'goals'
    if (!requirements.informationSources.length) return 'sources'
    if (requirements.answerProductQuestions === undefined || requirements.handleOrderQuestions === undefined) return 'capabilities'
    if (!requirements.businessType || !requirements.businessName) return 'business'
    if (requirements.escalationToHuman === undefined || requirements.collectCustomerInfo === undefined) return 'capabilities'
    return 'languages'
  })()

  return (
    <div className="h-[calc(100vh-3.5rem-2.5rem)] flex flex-col lg:flex-row">
      {/* Left: builder nav */}
      <aside className="hidden lg:flex w-52 shrink-0 border-r flex-col p-4 gap-1">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 px-2">Build steps</div>
        {STEPS.map((s, i) => {
          const active = currentStep === s.id
          const done = STEPS.findIndex((x) => x.id === currentStep) > i
          return (
            <div key={s.id} className={cn('flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-sm', active && 'bg-primary/10 text-primary font-medium')}>
              <div className={cn('size-5 rounded-full flex items-center justify-center text-[10px] border', done ? 'bg-primary text-primary-foreground border-primary' : active ? 'border-primary text-primary' : 'border-muted-foreground/30 text-muted-foreground')}>
                {done ? <Check className="size-3" /> : i + 1}
              </div>
              {s.label}
            </div>
          )
        })}
        <Separator className="my-3" />
        <Button variant="ghost" size="sm" onClick={reset} className="justify-start text-muted-foreground"><RotateCcw className="size-3.5 mr-2" /> Start over</Button>
      </aside>

      {/* Center: conversation */}
      <section className="flex-1 flex flex-col min-w-0 border-r bg-background">
        <div className="h-12 border-b flex items-center px-4 gap-2 shrink-0 bg-muted/30">
          <Sparkles className="size-4 text-primary" />
          <span className="text-sm font-medium">AI Builder</span>
          <Badge variant="secondary" className="ml-2 hidden sm:inline-flex">Discovery</Badge>
        </div>
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 scroll-thin">
          {turns.map((t, i) => (
            <div key={i} className={cn('flex animate-fade-in-up', t.role === 'user' ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[90%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm', t.role === 'user' ? 'bg-primary text-primary-foreground rounded-br-md' : 'bg-muted rounded-bl-md')}>
                <div className="whitespace-pre-wrap leading-relaxed break-words overflow-hidden">{t.content}</div>
                {t.options && t.role === 'assistant' && i === turns.length - 1 && pendingQuestion && (
                  <div className="mt-3 space-y-2">
                    {t.inputType === 'multichoice' && (
                      <div className="flex flex-wrap gap-1.5">
                        {t.options.map((opt) => (
                          <button key={opt} onClick={() => toggleOption(opt)}
                            className={cn('rounded-full border px-3 py-1.5 text-xs transition', selectedOptions.includes(opt) ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:border-primary/50')}>
                            {selectedOptions.includes(opt) && <Check className="size-3 inline mr-1" />}{opt}
                          </button>
                        ))}
                      </div>
                    )}
                    {t.inputType === 'choice' && (
                      <div className="flex flex-wrap gap-2">
                        {t.options.map((opt) => (
                          <Button key={opt} size="sm" variant="outline" onClick={() => answer(opt)} disabled={busy}>{opt}</Button>
                        ))}
                      </div>
                    )}
                    {t.inputType === 'multichoice' && selectedOptions.length > 0 && (
                      <Button size="sm" onClick={() => answer(selectedOptions)} disabled={busy}>
                        {busy ? <Loader2 className="size-3.5 mr-1 animate-spin" /> : <Check className="size-3.5 mr-1" />} Confirm
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-1.5">
                <span className="typing-dot size-1.5 rounded-full bg-muted-foreground" />
                <span className="typing-dot size-1.5 rounded-full bg-muted-foreground" style={{ animationDelay: '0.15s' }} />
                <span className="typing-dot size-1.5 rounded-full bg-muted-foreground" style={{ animationDelay: '0.3s' }} />
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div className="border-t p-3 shrink-0">
          {pendingQuestion?.inputType === 'text' ? (
            <div className="flex gap-2">
              <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !busy && input.trim() && answer(input.trim())}
                placeholder="Type your answer…" className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
                autoFocus disabled={busy} />
              <Button onClick={() => input.trim() && answer(input.trim())} disabled={busy || !input.trim()}>
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              <textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitText() } }}
                placeholder="Describe what you want your AI to handle…"
                className="flex-1 resize-none rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px] max-h-32"
                disabled={busy} />
              <VoiceOrb size={32} activeSize={52} onTranscript={(text, isFinal) => { if (isFinal) setInput((p) => (p + ' ' + text).trim()) }} />
              <Button onClick={() => submitText()} disabled={busy || !input.trim()} size="icon" className="h-11 w-11">
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Right: live agent plan */}
      <aside className="w-full lg:w-80 shrink-0 flex flex-col bg-muted/20">
        <div className="h-12 border-b flex items-center px-4 gap-2 shrink-0">
          <Bot className="size-4 text-primary" />
          <span className="text-sm font-medium">Live Agent Plan</span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3 scroll-thin">
          <PlanBlock icon={Sparkles} title="Purpose">
            {plan ? plan.purpose : 'The plan will appear here as the AI learns your requirements.'}
          </PlanBlock>

          <PlanBlock icon={ListChecks} title="Can">
            {plan ? (
              <ul className="space-y-1.5">
                {plan.capabilities.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs"><Check className="size-3.5 text-success mt-0.5 shrink-0" /> {c}</li>
                ))}
              </ul>
            ) : <EmptyHint />}
          </PlanBlock>

          <PlanBlock icon={ShieldCheck} title="Must not">
            {plan ? (
              <ul className="space-y-1.5">
                {plan.mustNot.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs"><span className="text-destructive mt-0.5">×</span> {c}</li>
                ))}
              </ul>
            ) : <EmptyHint />}
          </PlanBlock>

          <PlanBlock icon={MessagesSquare} title="Escalate when">
            {plan ? (
              <ul className="space-y-1.5">
                {plan.escalateWhen.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs"><ArrowRight className="size-3.5 text-violet-accent mt-0.5 shrink-0" /> {c}</li>
                ))}
              </ul>
            ) : <EmptyHint />}
          </PlanBlock>

          <PlanBlock icon={ShieldCheck} title="Guardrails">
            {plan ? (
              <div className="flex flex-wrap gap-1.5">
                {plan.guardrails.map((g, i) => <Badge key={i} variant="secondary" className="text-[10px]">{g}</Badge>)}
              </div>
            ) : <EmptyHint />}
          </PlanBlock>

          <PlanBlock icon={Database} title="Requirements captured">
            <div className="space-y-1 text-xs">
              <Row label="Goals" value={requirements.goals.length ? requirements.goals.join(', ') : '—'} />
              <Row label="Info sources" value={requirements.informationSources.length ? requirements.informationSources.join(', ') : '—'} />
              <Row label="Business" value={requirements.businessName || '—'} />
              <Row label="Type" value={requirements.businessType || '—'} />
              <Row label="Languages" value={requirements.languages === 'both' ? 'English + Bangla' : requirements.languages === 'bn' ? 'Bangla' : 'English'} />
              <Row label="Escalate" value={requirements.escalationToHuman === undefined ? '—' : requirements.escalationToHuman ? 'Yes' : 'No'} />
            </div>
          </PlanBlock>
        </div>
        <div className="border-t p-3 shrink-0">
          <Button className="w-full" disabled={!plan || busy} onClick={generateAgent}>
            <Wand2 className="size-4 mr-2" /> {busy ? 'Generating…' : 'Generate agent'}
          </Button>
          {!plan && <p className="text-[11px] text-muted-foreground text-center mt-2">Answer a few questions to unlock the plan.</p>}
        </div>
      </aside>
    </div>
  )
}

function PlanBlock({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="flex items-center gap-2 mb-2">
        <Icon className="size-3.5 text-primary" />
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</span>
      </div>
      <div className="text-sm text-foreground/90 leading-relaxed">{children}</div>
    </div>
  )
}
function EmptyHint() { return <p className="text-xs text-muted-foreground/70 italic">Not yet available.</p> }
function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-2"><span className="text-muted-foreground">{label}</span><span className="font-medium text-right truncate">{value}</span></div>
}
