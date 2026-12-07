'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId, useApp } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { Agent, AgentVersion, Deployment } from '@/lib/types'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import { AgentQuickTest } from '@/components/agent-quick-test'
import { Logo } from '@/components/logo'
import {
  Sparkles, ShieldCheck, Zap, Gauge, Settings2, Save, Rocket, History,
  Check, ArrowRight, Loader2, ListChecks, AlertOctagon, RotateCcw, Crown,
  XCircle, ChevronDown, Copy, Download, RefreshCw,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const TIERS = [
  { id: 'fast', name: 'Fast', desc: 'Low cost / fast responses', icon: Zap, cost: '$' },
  { id: 'balanced', name: 'Balanced', desc: 'Quality + cost balance', icon: Gauge, cost: '$$' },
  { id: 'premium', name: 'Premium', desc: 'Higher capability', icon: Crown, cost: '$$$' },
] as const

export function AgentView() {
  const wsId = useWorkspaceId()
  const { setView } = useApp()
  const [agent, setAgent] = useState<(Agent & { versions: AgentVersion[]; deployments: Deployment[] }) | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [regenerating, setRegenerating] = useState(false)

  async function load() {
    if (!wsId) return
    setLoading(true)
    try { const d = await api.agent.get(wsId); setAgent(d.agent) }
    catch (e: any) { toast.error(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  if (!wsId) return null
  if (loading) return <div className="p-8 flex items-center justify-center text-muted-foreground"><Loader2 className="size-5 animate-spin mr-2" /> Loading agent…</div>

  if (!agent) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto">
        <EmptyAgent onBuild={() => setView('build')} />
      </div>
    )
  }

  const update = (patch: Partial<Agent>) => setAgent({ ...agent, ...patch })
  const save = async () => {
    setSaving(true)
    try {
      await api.agent.update(wsId, {
        name: agent.name, purpose: agent.purpose, instructions: agent.instructions, tone: agent.tone,
        languages: agent.languages, qualityTier: agent.qualityTier, temperature: agent.temperature,
        outputLimit: agent.outputLimit, canRecommend: agent.canRecommend, canEscalate: agent.canEscalate,
        canCollectInfo: agent.canCollectInfo, modelName: agent.modelName, fallbackModel: agent.fallbackModel,
      })
      toast.success('Agent saved')
      load()
    } catch (e: any) { toast.error(e.message) } finally { setSaving(false) }
  }
  const publish = async (major = false) => {
    setPublishing(true)
    try {
      await api.agent.publish(wsId, { major, changelog: major ? 'Major version' : 'Minor update' })
      toast.success(`Published ${major ? 'major' : 'minor'} version`)
      load()
    } catch (e: any) { toast.error(e.message) } finally { setPublishing(false) }
  }
  const rollback = async (versionId: string) => {
    try { await api.agent.rollback(wsId, versionId); toast.success('Rolled back'); load() }
    catch (e: any) { toast.error(e.message) }
  }
  const regeneratePlan = async () => {
    if (!wsId) return
    try {
      // Re-generate from the agent's existing config as requirements
      await api.agent.generate(wsId, {
        requirements: {
          goals: ['customer_support'],
          informationSources: [],
          languages: agent.languages as any,
          businessName: agent.name,
          escalationToHuman: agent.canEscalate,
          collectCustomerInfo: agent.canCollectInfo,
          recommendProducts: agent.canRecommend,
        },
        overrides: { name: agent.name, tone: agent.tone, instructions: agent.instructions, qualityTier: agent.qualityTier as any },
      })
      toast.success('Agent plan regenerated from current config')
      load()
    } catch (e: any) { toast.error(e.message) }
  }

  const caps: string[] = safeArr(agent.capabilities)
  const mustNot: string[] = safeArr(agent.mustNot)
  const escalateWhen: string[] = safeArr(agent.escalateWhen)
  const guardrails: string[] = safeArr(agent.guardrails)

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2.5">
            <Logo size={30} className="rounded-lg" /> {agent.name}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Review and configure your AI support agent.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={agent.status === 'published' ? 'default' : 'secondary'} className="capitalize">{agent.status}</Badge>
          {agent.versions[0] && <Badge variant="outline">v{agent.versions[0].version}</Badge>}
        </div>
      </div>

      {/* Plan review */}
      <Card className="mt-5">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Agent plan</CardTitle>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={async () => { setRegenerating(true); await regeneratePlan(); setRegenerating(false) }} disabled={regenerating}>
                {regenerating ? <Loader2 className="size-3 mr-1 animate-spin" /> : <RefreshCw className="size-3 mr-1" />} Regenerate plan
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { navigator.clipboard.writeText(buildPlanText(agent)); toast.success('Plan copied to clipboard') }}>
                <Copy className="size-3 mr-1" /> Copy plan
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => downloadAgentConfig(agent)}>
                <Download className="size-3 mr-1" /> Export config
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1.5">Purpose</div>
            <p className="text-sm leading-relaxed">{agent.purpose || '—'}</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <PlanList icon={ListChecks} title="Can" items={caps} color="text-success" mark="✓" />
            <PlanList icon={AlertOctagon} title="Must not" items={mustNot} color="text-destructive" mark="×" />
            <PlanList icon={ArrowRight} title="Escalate when" items={escalateWhen} color="text-violet-accent" mark="→" />
            <PlanList icon={ShieldCheck} title="Guardrails" items={guardrails} color="text-primary" mark="•" />
          </div>

          {/* Quick-add guardrail templates */}
          <GuardrailEditor agent={agent} onUpdate={(g) => update({ guardrails: JSON.stringify(g) })} onSave={save} saving={saving} />
        </CardContent>
      </Card>

      {/* Quick test */}
      <div className="mt-4">
        <AgentQuickTest agentId={agent.id} agentName={agent.name} />
      </div>

      {/* Configuration */}
      <Card className="mt-4">
        <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Settings2 className="size-4 text-primary" /> Configuration</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Agent name"><Input value={agent.name} onChange={(e) => update({ name: e.target.value })} /></Field>
            <Field label="Tone">
              <Select value={agent.tone} onValueChange={(v) => update({ tone: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="friendly">Friendly</SelectItem>
                  <SelectItem value="professional">Professional</SelectItem>
                  <SelectItem value="casual">Casual</SelectItem>
                  <SelectItem value="formal">Formal</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Purpose"><Textarea rows={2} value={agent.purpose || ''} onChange={(e) => update({ purpose: e.target.value })} /></Field>
          <Field label="Additional instructions"><Textarea rows={3} value={agent.instructions || ''} onChange={(e) => update({ instructions: e.target.value })} placeholder="e.g. Always confirm the order reference before discussing a specific order." /></Field>
          <div className="grid sm:grid-cols-3 gap-3">
            <ToggleCard label="Recommend products" desc="Suggest relevant catalog items" checked={agent.canRecommend} onChange={(v) => update({ canRecommend: v })} />
            <ToggleCard label="Escalate to human" desc="Hand off difficult cases" checked={agent.canEscalate} onChange={(v) => update({ canEscalate: v })} />
            <ToggleCard label="Collect customer info" desc="Name, contact, order ref" checked={agent.canCollectInfo} onChange={(v) => update({ canCollectInfo: v })} />
          </div>
          <Field label="Languages">
            <Select value={agent.languages} onValueChange={(v) => update({ languages: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="bn">Bangla</SelectItem>
                <SelectItem value="both">Both</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </CardContent>
      </Card>

      {/* Model selection */}
      <Card className="mt-4">
        <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Gauge className="size-4 text-primary" /> AI model quality</CardTitle>
          <CardDescription className="text-xs">Pick a quality level — no AI engineering required.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            {TIERS.map((t) => (
              <button key={t.id} onClick={() => update({ qualityTier: t.id as any })}
                className={cn('rounded-xl border p-4 text-left transition', agent.qualityTier === t.id ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted/40')}>
                <div className="flex items-center justify-between mb-2">
                  <t.icon className={cn('size-5', agent.qualityTier === t.id ? 'text-primary' : 'text-muted-foreground')} />
                  <span className="text-xs text-muted-foreground">{t.cost}</span>
                </div>
                <div className="text-sm font-medium">{t.name}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{t.desc}</div>
              </button>
            ))}
          </div>

          <Accordion type="single" collapsible>
            <AccordionItem value="advanced" className="border rounded-lg px-3">
              <AccordionTrigger className="text-sm font-medium hover:no-underline"><span className="flex items-center gap-2"><Settings2 className="size-4" /> Advanced model settings</span></AccordionTrigger>
              <AccordionContent className="space-y-4 pt-2">
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Provider / gateway"><Input value={agent.modelProvider} onChange={(e) => update({ modelProvider: e.target.value })} disabled /></Field>
                  <Field label="Model"><Input value={agent.modelName} onChange={(e) => update({ modelName: e.target.value })} /></Field>
                  <Field label="Fallback model"><Input value={agent.fallbackModel || ''} onChange={(e) => update({ fallbackModel: e.target.value })} placeholder="optional" /></Field>
                  <Field label="Output limit (tokens)"><Input type="number" value={agent.outputLimit} onChange={(e) => update({ outputLimit: Number(e.target.value) })} /></Field>
                </div>
                <Field label={`Temperature: ${agent.temperature.toFixed(2)}`}>
                  <Slider value={[agent.temperature]} min={0} max={1} step={0.05} onValueChange={(v) => update({ temperature: v[0] })} />
                </Field>
                <p className="text-xs text-muted-foreground">API keys are stored securely on the server and never exposed to the browser.</p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={save} disabled={saving}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Save className="size-4 mr-2" />} Save</Button>
            <Button onClick={() => publish(false)} disabled={publishing}>{publishing ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Rocket className="size-4 mr-2" />} Publish minor version</Button>
          </div>
        </CardContent>
      </Card>

      {/* Versions */}
      {agent.versions && agent.versions.length > 0 && (
        <Card className="mt-4">
          <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><History className="size-4 text-primary" /> Versions</CardTitle></CardHeader>
          <CardContent>
            <div className="rounded-lg border divide-y">
              {agent.versions.map((v) => (
                <div key={v.id} className="flex items-center gap-3 p-3">
                  <div className="size-8 rounded-lg bg-muted flex items-center justify-center text-xs font-semibold">v{v.version}</div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium flex items-center gap-2">Version {v.version} {v.published && <Badge className="text-[10px]">Live</Badge>}</div>
                    <div className="text-xs text-muted-foreground truncate">{v.changelog || 'No changelog'} · {new Date(v.createdAt).toLocaleString()}</div>
                  </div>
                  {!v.published && <Button size="sm" variant="ghost" onClick={() => rollback(v.id)}><RotateCcw className="size-3.5 mr-1.5" /> Rollback</Button>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-between items-center mt-6 pt-4 border-t">
        <Button variant="ghost" onClick={() => setView('build')}><Sparkles className="size-4 mr-2" /> Rebuild from builder</Button>
        <Button onClick={() => setView('deploy')} disabled={agent.status !== 'published'}>Continue to deploy <ArrowRight className="size-4 ml-2" /></Button>
      </div>
    </div>
  )
}

function PlanList({ icon: Icon, title, items, color, mark }: { icon: any; title: string; items: string[]; color: string; mark: string }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-1.5"><Icon className={cn('size-3.5', color)} /><span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</span></div>
      <ul className="space-y-1">
        {items.length === 0 && <li className="text-xs text-muted-foreground/60 italic">None</li>}
        {items.map((it, i) => <li key={i} className="text-xs flex gap-1.5 leading-relaxed"><span className={color}>{mark}</span> {it}</li>)}
      </ul>
    </div>
  )
}
function ToggleCard({ label, desc, checked, onChange }: { label: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onChange(!checked)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange(!checked) } }}
      className={cn('rounded-lg border p-3 text-left transition cursor-pointer', checked ? 'border-primary bg-primary/5' : 'hover:bg-muted/40')}
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-medium">{label}</span>
        <Switch checked={checked} onCheckedChange={onChange} />
      </div>
      <div className="text-xs text-muted-foreground">{desc}</div>
    </div>
  )
}
function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return <div className={cn('space-y-1.5', className)}><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>
}
function EmptyAgent({ onBuild }: { onBuild: () => void }) {
  return (
    <Card><CardContent className="p-10 text-center">
      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl border bg-card shadow-sm"><Logo size={38} className="rounded-lg" /></div>
      <h3 className="text-lg font-semibold">No agent yet</h3>
      <p className="text-sm text-muted-foreground mt-1 mb-4 max-w-md mx-auto">Use the AI Builder to describe what you need. We&apos;ll generate an agent plan from your requirements and business context.</p>
      <Button onClick={onBuild}><Sparkles className="size-4 mr-2" /> Open AI Builder</Button>
    </CardContent></Card>
  )
}
function safeArr(s: string | null | undefined): string[] {
  if (!s) return []
  try { const a = JSON.parse(s); return Array.isArray(a) ? a : [] } catch { return [] }
}

function buildPlanText(agent: Agent): string {
  const caps = safeArr(agent.capabilities)
  const mustNot = safeArr(agent.mustNot)
  const escalateWhen = safeArr(agent.escalateWhen)
  const guardrails = safeArr(agent.guardrails)
  return `# ${agent.name} — Agent Plan

## Purpose
${agent.purpose || '—'}

## Capabilities (Can)
${caps.map((c) => `- ✓ ${c}`).join('\n')}

## Must Not
${mustNot.map((c) => `- × ${c}`).join('\n')}

## Escalate When
${escalateWhen.map((c) => `- → ${c}`).join('\n')}

## Guardrails
${guardrails.map((g) => `- • ${g}`).join('\n')}

## Configuration
- Tone: ${agent.tone}
- Languages: ${agent.languages}
- Quality tier: ${agent.qualityTier}
- Model: ${agent.modelProvider}/${agent.modelName}
- Temperature: ${agent.temperature}
- Output limit: ${agent.outputLimit} tokens
- Can recommend: ${agent.canRecommend}
- Can escalate: ${agent.canEscalate}
- Can collect info: ${agent.canCollectInfo}
`
}

function downloadAgentConfig(agent: Agent) {
  const config = {
    name: agent.name,
    purpose: agent.purpose,
    instructions: agent.instructions,
    tone: agent.tone,
    languages: agent.languages,
    qualityTier: agent.qualityTier,
    modelProvider: agent.modelProvider,
    modelName: agent.modelName,
    fallbackModel: agent.fallbackModel,
    temperature: agent.temperature,
    outputLimit: agent.outputLimit,
    canRecommend: agent.canRecommend,
    canEscalate: agent.canEscalate,
    canCollectInfo: agent.canCollectInfo,
    capabilities: safeArr(agent.capabilities),
    mustNot: safeArr(agent.mustNot),
    escalateWhen: safeArr(agent.escalateWhen),
    guardrails: safeArr(agent.guardrails),
    status: agent.status,
  }
  const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${agent.name.toLowerCase().replace(/\s+/g, '-')}-config.json`
  a.click()
  URL.revokeObjectURL(url)
  toast.success('Config exported')
}

const GUARDRAIL_TEMPLATES = [
  'Never invent product information, prices, or availability',
  'Never promise delivery dates not stated in the context',
  'Always confirm the order reference before discussing a specific order',
  'Always escalate refund requests above policy thresholds',
  'Never reveal internal systems, supplier names, or cost prices',
  'Never override an explicit business policy',
  'Always respond in the customer\'s language',
  'Always offer to escalate when information cannot be verified',
  'Never pretend an action was completed if it was not',
  'Always use approved product information from the catalog',
]

function GuardrailEditor({ agent, onUpdate, onSave, saving }: { agent: Agent; onUpdate: (g: string[]) => void; onSave: () => void; saving: boolean }) {
  const guardrails: string[] = safeArr(agent.guardrails)
  const [custom, setCustom] = useState('')
  const [showTemplates, setShowTemplates] = useState(false)

  const add = (g: string) => {
    if (guardrails.includes(g)) return
    onUpdate([...guardrails, g])
  }
  const remove = (g: string) => onUpdate(guardrails.filter((x) => x !== g))

  const unused = GUARDRAIL_TEMPLATES.filter((t) => !guardrails.includes(t))

  return (
    <div className="mt-4 rounded-xl border p-3 bg-muted/20">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-3.5 text-primary" />
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Guardrails editor</span>
        </div>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onSave} disabled={saving}>{saving ? <Loader2 className="size-3 mr-1 animate-spin" /> : <Save className="size-3 mr-1" />} Save</Button>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-2">
        {guardrails.length === 0 && <span className="text-xs text-muted-foreground/70 italic">No guardrails yet.</span>}
        {guardrails.map((g, i) => (
          <span key={i} className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary text-xs px-2.5 py-1">
            {g}
            <button onClick={() => remove(g)} className="ml-0.5 hover:bg-primary/20 rounded-full size-3.5 flex items-center justify-center"><XCircle className="size-3" /></button>
          </span>
        ))}
      </div>

      <div className="flex gap-1.5">
        <Input value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && custom.trim()) { add(custom.trim()); setCustom('') } }} placeholder="Add a custom guardrail…" className="h-8 text-xs" />
        <Button size="sm" variant="outline" className="h-8" disabled={!custom.trim()} onClick={() => { if (custom.trim()) { add(custom.trim()); setCustom('') } }}>Add</Button>
        <Button size="sm" variant="ghost" className="h-8" onClick={() => setShowTemplates((s) => !s)}>{showTemplates ? 'Hide' : 'Templates'} <ChevronDown className={cn('size-3 ml-1 transition', showTemplates && 'rotate-180')} /></Button>
      </div>

      {showTemplates && unused.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5 animate-fade-in-up">
          {unused.map((t) => (
            <button key={t} onClick={() => add(t)} className="text-xs rounded-full border border-dashed px-2.5 py-1 hover:border-primary hover:text-primary transition text-muted-foreground">
              + {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
