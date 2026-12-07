'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { BusinessProfile, Product, Policy, Faq, BusinessRule, ContextSource, ContextConflict, ContextHealth } from '@/lib/types'
import { ContextSearch } from '@/components/context-search'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { toast } from 'sonner'
import {
  Building2, Package, FileText, HelpCircle, ShieldCheck, Database as DbIcon, HeartPulse,
  Plus, Pencil, Trash2, Globe, Upload, FileUp, AlignLeft, AlertTriangle, Check, RefreshCw, Loader2, ChevronUp, ChevronDown, Zap,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type Tab = 'business' | 'products' | 'policies' | 'faqs' | 'rules' | 'sources' | 'health'

export function ContextView() {
  const wsId = useWorkspaceId()
  const [tab, setTab] = useState<Tab>('business')
  const [business, setBusiness] = useState<BusinessProfile | null>(null)
  const [products, setProducts] = useState<Product[]>([])
  const [policies, setPolicies] = useState<Policy[]>([])
  const [faqs, setFaqs] = useState<Faq[]>([])
  const [rules, setRules] = useState<BusinessRule[]>([])
  const [sources, setSources] = useState<ContextSource[]>([])
  const [conflicts, setConflicts] = useState<ContextConflict[]>([])
  const [health, setHealth] = useState<ContextHealth | null>(null)
  const [loading, setLoading] = useState(true)

  async function load() {
    if (!wsId) return
    setLoading(true)
    try {
      const d = await api.context.get(wsId)
      setBusiness(d.business); setProducts(d.products); setPolicies(d.policies)
      setFaqs(d.faqs); setRules(d.rules); setSources(d.sources); setConflicts(d.conflicts); setHealth(d.health)
    } catch (e: any) { toast.error(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  if (!wsId) return null

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Business Context</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Structured context the AI uses — not a generic knowledge base.</p>
        </div>
        <div className="flex items-center gap-2">
          {health && (
            <Badge variant={health.ready ? 'default' : 'secondary'} className={cn('gap-1.5', !health.ready && 'text-warning')}>
              <HeartPulse className="size-3.5" /> {health.percent}% ready
            </Badge>
          )}
          <div className="flex items-center gap-2">
            <ContextSearch />
            <Button variant="outline" size="sm" onClick={load} disabled={loading}><RefreshCw className={cn('size-3.5 mr-1.5', loading && 'animate-spin')} /> Refresh</Button>
          </div>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="mt-5">
        <TabsList className="w-full justify-start overflow-x-auto h-auto flex-wrap sm:flex-nowrap">
          <TabsTrigger value="business" className="gap-1.5"><Building2 className="size-3.5" /> Business</TabsTrigger>
          <TabsTrigger value="products" className="gap-1.5"><Package className="size-3.5" /> Products <Count n={products.length} /></TabsTrigger>
          <TabsTrigger value="policies" className="gap-1.5"><FileText className="size-3.5" /> Policies <Count n={policies.length} /></TabsTrigger>
          <TabsTrigger value="faqs" className="gap-1.5"><HelpCircle className="size-3.5" /> FAQs <Count n={faqs.length} /></TabsTrigger>
          <TabsTrigger value="rules" className="gap-1.5"><ShieldCheck className="size-3.5" /> Rules <Count n={rules.length} /></TabsTrigger>
          <TabsTrigger value="sources" className="gap-1.5"><DbIcon className="size-3.5" /> Sources <Count n={sources.length} /></TabsTrigger>
          <TabsTrigger value="health" className="gap-1.5"><HeartPulse className="size-3.5" /> Health {health && health.issues.length > 0 && <span className="ml-1 text-warning">•</span>}</TabsTrigger>
        </TabsList>

        <TabsContent value="business" className="mt-4"><BusinessTab wsId={wsId} business={business} onSaved={load} /></TabsContent>
        <TabsContent value="products" className="mt-4"><ProductsTab wsId={wsId} products={products} sources={sources} onSaved={load} /></TabsContent>
        <TabsContent value="policies" className="mt-4"><PoliciesTab wsId={wsId} policies={policies} sources={sources} onSaved={load} /></TabsContent>
        <TabsContent value="faqs" className="mt-4"><FaqsTab wsId={wsId} faqs={faqs} sources={sources} onSaved={load} /></TabsContent>
        <TabsContent value="rules" className="mt-4"><RulesTab wsId={wsId} rules={rules} sources={sources} onSaved={load} /></TabsContent>
        <TabsContent value="sources" className="mt-4"><SourcesTab wsId={wsId} sources={sources} onSaved={load} /></TabsContent>
        <TabsContent value="health" className="mt-4"><HealthTab health={health} conflicts={conflicts} wsId={wsId} onSaved={load} onJump={(t) => setTab(t)} /></TabsContent>
      </Tabs>
    </div>
  )
}

function Count({ n }: { n: number }) {
  return <span className="ml-1 text-[10px] rounded-full bg-muted px-1.5 py-0.5 text-muted-foreground">{n}</span>
}

// ============ Business Tab ============
function BusinessTab({ wsId, business, onSaved }: { wsId: string; business: BusinessProfile | null; onSaved: () => void }) {
  const [form, setForm] = useState<Partial<BusinessProfile>>(business ?? { name: '', language: 'en', currency: 'USD' })
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (business) setForm(business) }, [business])
  const save = async () => {
    setSaving(true)
    try {
      await api.context.upsert(wsId, { action: 'business', business: form })
      toast.success('Business profile saved')
      onSaved()
    } catch (e: any) { toast.error(e.message) } finally { setSaving(false) }
  }
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Business profile</CardTitle></CardHeader>
      <CardContent className="grid sm:grid-cols-2 gap-4">
        <Field label="Business name"><Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Samsung Bangladesh" /></Field>
        <Field label="Business type"><Input value={form.type || ''} onChange={(e) => setForm({ ...form, type: e.target.value })} placeholder="clothing, electronics, restaurant" /></Field>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <Field label="Location"><Input value={form.location || ''} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Dhaka, Bangladesh" /></Field>
        <Field label="Brand tone"><Input value={form.brandTone || ''} onChange={(e) => setForm({ ...form, brandTone: e.target.value })} placeholder="friendly, professional" /></Field>
        <Field label="Business hours"><Input value={form.businessHours || ''} onChange={(e) => setForm({ ...form, businessHours: e.target.value })} placeholder="Sat–Thu, 10am–8pm" /></Field>
        <Field label="Currency"><Input value={form.currency || ''} onChange={(e) => setForm({ ...form, currency: e.target.value })} placeholder="BDT" /></Field>
        <Field label="Email"><Input value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Phone"><Input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
        <Field label="Address" className="sm:col-span-2"><Input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
        <Field label="Language">
          <Select value={form.language || 'en'} onValueChange={(v) => setForm({ ...form, language: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="en">English</SelectItem>
              <SelectItem value="bn">Bangla</SelectItem>
              <SelectItem value="both">Both</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <div className="sm:col-span-2 flex justify-end pt-2"><Button onClick={save} disabled={saving}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Save profile</Button></div>
      </CardContent>
    </Card>
  )
}

// ============ Products Tab ============
function ProductsTab({ wsId, products, sources, onSaved }: { wsId: string; products: Product[]; sources: ContextSource[]; onSaved: () => void }) {
  const [editing, setEditing] = useState<Product | null>(null)
  const [open, setOpen] = useState(false)
  const blank: Partial<Product> = { name: '', category: '', description: '', price: undefined, currency: 'USD', availability: 'in_stock' }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{products.length} product(s) in catalog.</p>
        <Button size="sm" onClick={() => { setEditing(blank as any); setOpen(true) }}><Plus className="size-4 mr-1.5" /> Add product</Button>
      </div>
      <div className="rounded-xl border divide-y max-h-[60vh] overflow-y-auto scroll-thin">
        {products.length === 0 && <EmptyState icon={Package} text="No products yet. Add one or import a CSV from the Sources tab." />}
        {products.map((p) => (
          <div key={p.id} className="flex items-center gap-3 p-3 hover:bg-muted/30">
            <div className="size-9 rounded-lg bg-muted flex items-center justify-center text-xs font-semibold shrink-0">{p.name[0]?.toUpperCase()}</div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{p.name}</div>
              <div className="text-xs text-muted-foreground truncate">{p.category}{p.category && ' · '}{p.description?.slice(0, 60)}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-sm font-medium">{p.price != null ? `${p.currency} ${p.price}` : <span className="text-warning text-xs">no price</span>}</div>
              <div className="text-[11px] text-muted-foreground">{p.availability?.replace('_', ' ') ?? '—'}</div>
            </div>
            <div className="flex gap-1 shrink-0">
              <Button size="icon" variant="ghost" className="size-8" onClick={() => { setEditing(p); setOpen(true) }}><Pencil className="size-3.5" /></Button>
              <Button size="icon" variant="ghost" className="size-8 text-destructive" onClick={async () => { await api.context.remove(wsId, 'product', p.id); toast.success('Deleted'); onSaved() }}><Trash2 className="size-3.5" /></Button>
            </div>
          </div>
        ))}
      </div>
      <ProductDialog open={open} onOpenChange={setOpen} product={editing} sources={sources} wsId={wsId} onSaved={() => { setOpen(false); onSaved() }} />
    </div>
  )
}

function ProductDialog({ open, onOpenChange, product, sources, wsId, onSaved }: any) {
  const [form, setForm] = useState<Partial<Product>>(product ?? {})
  const [saving, setSaving] = useState(false)
  useEffect(() => { setForm(product ?? {}) }, [product])
  const save = async () => {
    setSaving(true)
    try {
      await api.context.upsert(wsId, { action: 'product', product: { ...form, id: product?.id } })
      toast.success(product?.id ? 'Product updated' : 'Product added')
      onSaved()
    } catch (e: any) { toast.error(e.message) } finally { setSaving(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-lg">
        <DialogHeader><DialogTitle>{product?.id ? 'Edit product' : 'Add product'}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Name" className="sm:col-span-2"><Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Category"><Input value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
          <Field label="Price"><Input type="number" value={form.price ?? ''} onChange={(e) => setForm({ ...form, price: e.target.value ? Number(e.target.value) : undefined })} /></Field>
          <Field label="Currency"><Input value={form.currency || 'USD'} onChange={(e) => setForm({ ...form, currency: e.target.value })} /></Field>
          <Field label="Availability">
            <Select value={form.availability || 'in_stock'} onValueChange={(v) => setForm({ ...form, availability: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="in_stock">In stock</SelectItem>
                <SelectItem value="limited">Limited</SelectItem>
                <SelectItem value="out_of_stock">Out of stock</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Variants (JSON)" className="sm:col-span-2"><Textarea rows={2} placeholder='[{"name":"Size","options":["S","M","L"]}]' value={typeof form.variants === 'string' ? form.variants : JSON.stringify(form.variants || [], null, 0)} onChange={(e) => setForm({ ...form, variants: e.target.value })} /></Field>
          <Field label="Source (optional)" className="sm:col-span-2">
            <Select value={form.sourceId || 'none'} onValueChange={(v) => setForm({ ...form, sourceId: v === 'none' ? undefined : v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {sources.map((s: ContextSource) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={saving || !form.name}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============ Policies Tab ============
function PoliciesTab({ wsId, policies, sources, onSaved }: { wsId: string; policies: Policy[]; sources: ContextSource[]; onSaved: () => void }) {
  const [editing, setEditing] = useState<Policy | null>(null)
  const [open, setOpen] = useState(false)
  const types = ['returns', 'refunds', 'delivery', 'shipping', 'warranty', 'payment', 'cancellation']
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{policies.length} policy document(s).</p>
        <Button size="sm" onClick={() => { setEditing({} as any); setOpen(true) }}><Plus className="size-4 mr-1.5" /> Add policy</Button>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {policies.length === 0 && <div className="sm:col-span-2"><EmptyState icon={FileText} text="No policies yet. Add return, delivery, payment policies to improve reliability." /></div>}
        {policies.map((p) => (
          <Card key={p.id} className="p-4">
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="capitalize text-[10px]">{p.type}</Badge>
                <span className="font-medium text-sm">{p.title}</span>
              </div>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" className="size-7" onClick={() => { setEditing(p); setOpen(true) }}><Pencil className="size-3.5" /></Button>
                <Button size="icon" variant="ghost" className="size-7 text-destructive" onClick={async () => { await api.context.remove(wsId, 'policy', p.id); onSaved() }}><Trash2 className="size-3.5" /></Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed">{p.content}</p>
            {p.source && <div className="mt-2 text-[10px] text-muted-foreground">Source: {p.source.name}</div>}
          </Card>
        ))}
      </div>
      <PolicyDialog open={open} onOpenChange={setOpen} policy={editing} sources={sources} types={types} wsId={wsId} onSaved={() => { setOpen(false); onSaved() }} />
    </div>
  )
}
function PolicyDialog({ open, onOpenChange, policy, sources, types, wsId, onSaved }: any) {
  const [form, setForm] = useState<Partial<Policy>>(policy ?? {})
  const [saving, setSaving] = useState(false)
  useEffect(() => { setForm(policy ?? {}) }, [policy])
  const save = async () => {
    setSaving(true)
    try { await api.context.upsert(wsId, { action: 'policy', policy: { ...form, id: policy?.id } }); toast.success('Saved'); onSaved() }
    catch (e: any) { toast.error(e.message) } finally { setSaving(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-lg">
        <DialogHeader><DialogTitle>{policy?.id ? 'Edit policy' : 'Add policy'}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Field label="Type">
            <Select value={form.type || 'returns'} onValueChange={(v) => setForm({ ...form, type: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{types.map((t: string) => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Title"><Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Content"><Textarea rows={4} value={form.content || ''} onChange={(e) => setForm({ ...form, content: e.target.value })} /></Field>
          <Field label="Region (optional)"><Input value={form.region || ''} onChange={(e) => setForm({ ...form, region: e.target.value })} placeholder="e.g. Dhaka, nationwide" /></Field>
          <Field label="Source (optional)">
            <Select value={form.sourceId || 'none'} onValueChange={(v) => setForm({ ...form, sourceId: v === 'none' ? undefined : v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="none">None</SelectItem>{sources.map((s: ContextSource) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={saving || !form.title}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ============ FAQs Tab ============
function FaqsTab({ wsId, faqs, sources, onSaved }: { wsId: string; faqs: Faq[]; sources: ContextSource[]; onSaved: () => void }) {
  const [editing, setEditing] = useState<Faq | null>(null)
  const [open, setOpen] = useState(false)
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{faqs.length} approved FAQ(s).</p>
        <Button size="sm" onClick={() => { setEditing({} as any); setOpen(true) }}><Plus className="size-4 mr-1.5" /> Add FAQ</Button>
      </div>
      <div className="rounded-xl border divide-y max-h-[60vh] overflow-y-auto scroll-thin">
        {faqs.length === 0 && <EmptyState icon={HelpCircle} text="No FAQs yet." />}
        {faqs.map((f) => (
          <div key={f.id} className="p-3.5 hover:bg-muted/30">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">Q: {f.question}</div>
                <div className="text-xs text-muted-foreground mt-1 leading-relaxed">{f.answer}</div>
                {f.source && <div className="mt-1.5 text-[10px] text-muted-foreground">Source: {f.source.name}</div>}
              </div>
              <div className="flex gap-1 shrink-0">
                <Button size="icon" variant="ghost" className="size-7" onClick={() => { setEditing(f); setOpen(true) }}><Pencil className="size-3.5" /></Button>
                <Button size="icon" variant="ghost" className="size-7 text-destructive" onClick={async () => { await api.context.remove(wsId, 'faq', f.id); onSaved() }}><Trash2 className="size-3.5" /></Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <FaqDialog open={open} onOpenChange={setOpen} faq={editing} sources={sources} wsId={wsId} onSaved={() => { setOpen(false); onSaved() }} />
    </div>
  )
}
function FaqDialog({ open, onOpenChange, faq, sources, wsId, onSaved }: any) {
  const [form, setForm] = useState<Partial<Faq>>(faq ?? {})
  const [saving, setSaving] = useState(false)
  useEffect(() => { setForm(faq ?? {}) }, [faq])
  const save = async () => { setSaving(true); try { await api.context.upsert(wsId, { action: 'faq', faq: { ...form, id: faq?.id } }); toast.success('Saved'); onSaved() } catch (e: any) { toast.error(e.message) } finally { setSaving(false) } }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent aria-describedby={undefined} className="max-w-lg">
      <DialogHeader><DialogTitle>{faq?.id ? 'Edit FAQ' : 'Add FAQ'}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <Field label="Question"><Input value={form.question || ''} onChange={(e) => setForm({ ...form, question: e.target.value })} /></Field>
        <Field label="Answer"><Textarea rows={3} value={form.answer || ''} onChange={(e) => setForm({ ...form, answer: e.target.value })} /></Field>
        <Field label="Source (optional)"><Select value={form.sourceId || 'none'} onValueChange={(v) => setForm({ ...form, sourceId: v === 'none' ? undefined : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">None</SelectItem>{sources.map((s: ContextSource) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></Field>
      </div>
      <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={saving || !form.question}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Save</Button></DialogFooter>
    </DialogContent></Dialog>
  )
}

// ============ Rules Tab ============
function RulesTab({ wsId, rules, sources, onSaved }: { wsId: string; rules: BusinessRule[]; sources: ContextSource[]; onSaved: () => void }) {
  const [editing, setEditing] = useState<BusinessRule | null>(null)
  const [open, setOpen] = useState(false)
  const ruleTypes = [
    { value: 'must', label: 'Must do', color: 'text-success' },
    { value: 'must_not', label: 'Must not', color: 'text-destructive' },
    { value: 'escalate', label: 'Escalate when', color: 'text-violet-accent' },
    { value: 'approve', label: 'Needs approval', color: 'text-warning' },
  ]
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{rules.length} active business rule(s).</p>
        <Button size="sm" onClick={() => { setEditing({} as any); setOpen(true) }}><Plus className="size-4 mr-1.5" /> Add rule</Button>
      </div>
      <div className="rounded-xl border divide-y max-h-[60vh] overflow-y-auto scroll-thin">
        {rules.length === 0 && <EmptyState icon={ShieldCheck} text="No rules yet. Rules tell the AI what it must do, must never do, and when to escalate." />}
        {rules.map((r) => (
          <div key={r.id} className="flex items-start gap-3 p-3.5 hover:bg-muted/30">
            <Badge variant="secondary" className={cn('text-[10px] capitalize', ruleTypes.find((t) => t.value === r.type)?.color)}>{r.type.replace('_', ' ')}</Badge>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">{r.title}</div>
              <div className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{r.content}</div>
            </div>
            <div className="flex gap-1 shrink-0">
              <Button size="icon" variant="ghost" className="size-7" onClick={() => { setEditing(r); setOpen(true) }}><Pencil className="size-3.5" /></Button>
              <Button size="icon" variant="ghost" className="size-7 text-destructive" onClick={async () => { await api.context.remove(wsId, 'rule', r.id); onSaved() }}><Trash2 className="size-3.5" /></Button>
            </div>
          </div>
        ))}
      </div>
      <RuleDialog open={open} onOpenChange={setOpen} rule={editing} sources={sources} wsId={wsId} onSaved={() => { setOpen(false); onSaved() }} />
    </div>
  )
}
function RuleDialog({ open, onOpenChange, rule, sources, wsId, onSaved }: any) {
  const [form, setForm] = useState<Partial<BusinessRule>>(rule ?? { type: 'must_not', active: true })
  const [saving, setSaving] = useState(false)
  useEffect(() => { setForm(rule ?? { type: 'must_not', active: true }) }, [rule])
  const save = async () => { setSaving(true); try { await api.context.upsert(wsId, { action: 'rule', rule: { ...form, id: rule?.id } }); toast.success('Saved'); onSaved() } catch (e: any) { toast.error(e.message) } finally { setSaving(false) } }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent aria-describedby={undefined} className="max-w-lg">
      <DialogHeader><DialogTitle>{rule?.id ? 'Edit rule' : 'Add rule'}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <Field label="Type"><Select value={form.type || 'must_not'} onValueChange={(v) => setForm({ ...form, type: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="must">Must do</SelectItem><SelectItem value="must_not">Must not</SelectItem><SelectItem value="escalate">Escalate when</SelectItem><SelectItem value="approve">Needs approval</SelectItem></SelectContent></Select></Field>
        <Field label="Title"><Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Content"><Textarea rows={3} value={form.content || ''} onChange={(e) => setForm({ ...form, content: e.target.value })} /></Field>
        <div className="flex items-center gap-2"><Switch checked={form.active ?? true} onCheckedChange={(v) => setForm({ ...form, active: v })} /><Label className="text-sm">Active</Label></div>
        <Field label="Source (optional)"><Select value={form.sourceId || 'none'} onValueChange={(v) => setForm({ ...form, sourceId: v === 'none' ? undefined : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">None</SelectItem>{sources.map((s: ContextSource) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></Field>
      </div>
      <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={saving || !form.title}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Save</Button></DialogFooter>
    </DialogContent></Dialog>
  )
}

// ============ Sources Tab ============
function SourcesTab({ wsId, sources, onSaved }: { wsId: string; sources: ContextSource[]; onSaved: () => void }) {
  const [ingestOpen, setIngestOpen] = useState(false)
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-sm text-muted-foreground">Information sources. Higher priority = more authoritative. Conflicts are flagged, never silently chosen.</p>
        <Button size="sm" onClick={() => setIngestOpen(true)}><Plus className="size-4 mr-1.5" /> Add source</Button>
      </div>
      <div className="rounded-xl border divide-y">
        {sources.length === 0 && <EmptyState icon={DbIcon} text="No sources connected. Add your website, upload files, or enter information manually." />}
        {sources.map((s, idx) => {
          const freshness = computeFreshness(s.fetchedAt)
          return (
          <div key={s.id} className="flex items-center gap-3 p-3.5 hover:bg-muted/30">
            <div className="flex flex-col gap-0.5 shrink-0">
              <button
                onClick={() => changePriority(wsId, s, 10, onSaved)}
                disabled={idx === 0}
                className="size-5 rounded text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition"
                title="Increase priority"
                aria-label="Increase priority"
              >
                <ChevronUp className="size-3.5" />
              </button>
              <button
                onClick={() => changePriority(wsId, s, -10, onSaved)}
                disabled={idx === sources.length - 1}
                className="size-5 rounded text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed transition"
                title="Decrease priority"
                aria-label="Decrease priority"
              >
                <ChevronDown className="size-3.5" />
              </button>
            </div>
            <div className="size-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground"><SourceIcon type={s.type} /></div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate flex items-center gap-2">
                {s.name}
                {s.status === 'error' && <Badge variant="destructive" className="text-[9px]">Error</Badge>}
              </div>
              <div className="text-xs text-muted-foreground capitalize flex items-center gap-2 flex-wrap">
                <span>{s.type} · priority <span className="font-medium text-foreground/80">{s.priority}</span> · {s.itemCount} item(s)</span>
                {freshness && (
                  <span className={cn('inline-flex items-center gap-1', freshness.cls)}>
                    <span className={cn('size-1.5 rounded-full', freshness.dot)} /> {freshness.label}
                  </span>
                )}
              </div>
            </div>
            {s.type === 'website' && (
              <Button size="sm" variant="ghost" className="size-7" title="Re-fetch source" onClick={() => refreshSource(wsId, s, onSaved)}><RefreshCw className="size-3.5" /></Button>
            )}
            <Button size="icon" variant="ghost" className="size-7 text-destructive" onClick={async () => { await api.context.remove(wsId, 'source', s.id); onSaved() }}><Trash2 className="size-3.5" /></Button>
          </div>
          )
        })}
      </div>
      <IngestDialog open={ingestOpen} onOpenChange={setIngestOpen} wsId={wsId} onSaved={() => { setIngestOpen(false); onSaved() }} />
    </div>
  )
}

function SourceIcon({ type }: { type: string }) {
  if (type === 'website') return <Globe className="size-4" />
  if (type === 'catalog') return <Package className="size-4" />
  if (type === 'manual') return <AlignLeft className="size-4" />
  return <FileUp className="size-4" />
}

function IngestDialog({ open, onOpenChange, wsId, onSaved }: any) {
  const [mode, setMode] = useState<'website' | 'smart_crawl' | 'manual_text' | 'csv_products'>('smart_crawl')
  const [url, setUrl] = useState('')
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const modes = [
    { id: 'smart_crawl', label: 'Smart Crawl', icon: Zap, desc: 'Auto-crawls multiple pages (about, FAQ, policies, products) and extracts everything.' },
    { id: 'website', label: 'Single page', icon: Globe, desc: 'Crawl one page and extract business info.' },
    { id: 'manual_text', label: 'Manual text', icon: AlignLeft, desc: 'Paste policies, FAQs or business description. AI structures it.' },
    { id: 'csv_products', label: 'CSV products', icon: FileUp, desc: 'Paste CSV with headers: name, category, price, availability.' },
  ] as const
  const submit = async () => {
    setBusy(true)
    try {
      const body: any = { mode }
      if (mode === 'website' || mode === 'smart_crawl') body.url = url
      else { body.name = name; body.text = text }
      const r = await api.context.ingest(wsId, body) as any
      if (r.error) toast.error(r.error)
      else {
        const r2 = r as any
        const msg = mode === 'smart_crawl'
          ? `Smart crawl complete: ${r2.pagesCrawled ?? 0} pages, ${r2.created?.policies ?? 0} policies, ${r2.created?.faqs ?? 0} FAQs, ${r2.created?.products ?? 0} products`
          : `Imported ${r2.created?.policies ?? 0} policies, ${r2.created?.faqs ?? 0} FAQs, ${r2.created?.products ?? 0} products`
        toast.success(msg)
      }
      onSaved()
      setUrl(''); setName(''); setText('')
    } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent aria-describedby={undefined} className="max-w-xl">
      <DialogHeader><DialogTitle>Add information source</DialogTitle></DialogHeader>
      <div className="grid grid-cols-3 gap-2">
        {modes.map((m) => (
          <button key={m.id} onClick={() => setMode(m.id)} className={cn('rounded-lg border p-3 text-left transition', mode === m.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50')}>
            <m.icon className="size-4 text-primary mb-1.5" />
            <div className="text-xs font-medium">{m.label}</div>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{modes.find((m) => m.id === mode)?.desc}</p>
      <div className="space-y-3">
        {(mode === 'website' || mode === 'smart_crawl') && <Field label="Website URL"><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourbusiness.com" /></Field>}
        {mode !== 'website' && mode !== 'smart_crawl' && <Field label="Source name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Return policy doc" /></Field>}
        {mode === 'manual_text' && <Field label="Text"><Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste your policies, FAQs, or business description here…" /></Field>}
        {mode === 'csv_products' && (
          <>
            <Field label="CSV content"><Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'name,category,price,availability\nMidnight Hoodie,Hoodies,2490,in_stock'} /></Field>
            {text.trim() && <CsvPreview text={text} />}
          </>
        )}
      </div>
      <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={submit} disabled={busy || (mode === 'website' ? !url : !text)}>{busy ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Upload className="size-4 mr-2" />} Import</Button></DialogFooter>
    </DialogContent></Dialog>
  )
}

function CsvPreview({ text }: { text: string }) {
  const rows = parseCsvLocal(text)
  if (rows.length < 2) {
    return (
      <div className="rounded-lg border border-warning/30 bg-warning/5 p-2.5 text-xs text-warning flex items-center gap-1.5">
        <AlertTriangle className="size-3.5" /> Add a header row + at least one product row to see a preview.
      </div>
    )
  }
  const headers = rows[0]
  const dataRows = rows.slice(1).filter((r) => r.some((c) => c.trim()))
  return (
    <div className="rounded-lg border overflow-hidden">
      <div className="px-3 py-1.5 bg-muted/50 border-b flex items-center justify-between">
        <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Live preview</span>
        <Badge variant="secondary" className="text-[9px]">{dataRows.length} products detected</Badge>
      </div>
      <div className="max-h-40 overflow-auto scroll-thin">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-muted/80 backdrop-blur">
            <tr>{headers.map((h, i) => <th key={i} className="text-left font-medium px-2 py-1 border-b">{h || `col ${i+1}`}</th>)}</tr>
          </thead>
          <tbody>
            {dataRows.slice(0, 20).map((r, i) => (
              <tr key={i} className="hover:bg-muted/30">
                {headers.map((_, ci) => <td key={ci} className="px-2 py-1 border-b border-muted/40 truncate max-w-[120px]">{r[ci] || <span className="text-muted-foreground/40">—</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dataRows.length > 20 && <div className="px-3 py-1 text-[10px] text-muted-foreground border-t">+ {dataRows.length - 20} more rows</div>}
    </div>
  )
}

function parseCsvLocal(text: string): string[][] {
  const rows: string[][] = []
  let field = '', row: string[] = [], inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') { if (text[i+1] === '"') { field += '"'; i++ } else inQuotes = false }
      else field += ch
    } else {
      if (ch === '"') inQuotes = true
      else if (ch === ',') { row.push(field); field = '' }
      else if (ch === '\n' || ch === '\r') { if (field || row.length) { row.push(field); rows.push(row); row = []; field = '' } if (ch === '\r' && text[i+1] === '\n') i++ }
      else field += ch
    }
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

// ============ Health Tab ============
function HealthTab({ health, conflicts, wsId, onSaved, onJump }: { health: ContextHealth | null; conflicts: ContextConflict[]; wsId: string; onSaved: () => void; onJump: (t: Tab) => void }) {
  if (!health) return null
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="text-sm font-medium">Business Context readiness</div>
              <div className="text-xs text-muted-foreground">Actionable checks — no meaningless AI scores.</div>
            </div>
            <div className={cn('text-2xl font-semibold', health.ready ? 'text-success' : 'text-warning')}>{health.percent}%</div>
          </div>
          <Progress value={health.percent} className="h-2" />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4 text-xs">
            <Stat label="Products" value={health.counts.products} ok={health.counts.products > 0} />
            <Stat label="Policies" value={health.counts.policies} ok={health.counts.policies >= 3} />
            <Stat label="FAQs" value={health.counts.faqs} ok={health.counts.faqs > 0} />
            <Stat label="Rules" value={health.counts.rules} ok={health.counts.rules > 0} />
            <Stat label="Sources" value={health.counts.sources} ok={health.counts.sources > 0} />
            <Stat label="Conflicts" value={health.counts.conflicts} ok={health.counts.conflicts === 0} warn={health.counts.conflicts > 0} />
          </div>
        </CardContent>
      </Card>

      {conflicts.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="size-4 text-warning" /> Information conflicts ({conflicts.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {conflicts.map((c) => (
              <div key={c.id} className="rounded-lg border p-3">
                <div className="text-sm font-medium mb-2">{c.topic}</div>
                <div className="grid sm:grid-cols-2 gap-2 mb-2">
                  <div className="rounded-md bg-muted/50 p-2.5">
                    <div className="text-[10px] text-muted-foreground mb-1">Source A: {c.sourceA.name}</div>
                    <div className="text-xs">{c.valueA}</div>
                  </div>
                  <div className="rounded-md bg-muted/50 p-2.5">
                    <div className="text-[10px] text-muted-foreground mb-1">Source B: {c.sourceB.name}</div>
                    <div className="text-xs">{c.valueB}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-muted-foreground">Recommended: {c.recommended === 'A' ? c.sourceA.name : c.sourceB.name}</span>
                  <Button size="sm" variant="outline" onClick={async () => { await api.context.upsert(wsId, { action: 'resolve_conflict', conflict: { id: c.id, resolvedSourceId: c.recommended === 'A' ? c.sourceA.id : c.sourceB.id } }); toast.success('Conflict resolved'); onSaved() }}>
                    <Check className="size-3.5 mr-1.5" /> Approve recommended
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Issues to review</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {health.issues.length === 0 && <div className="text-sm text-muted-foreground flex items-center gap-2"><Check className="size-4 text-success" /> Everything looks good.</div>}
          {health.issues.map((iss, i) => (
            <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
              <div className={cn('size-8 rounded-lg flex items-center justify-center', iss.severity === 'warning' ? 'bg-warning/15 text-warning' : 'bg-muted text-muted-foreground')}><AlertTriangle className="size-4" /></div>
              <div className="flex-1 min-w-0">
                <div className="text-sm">{iss.message}</div>
                <div className="text-xs text-muted-foreground">{iss.area}{iss.action ? ` · ${iss.action}` : ''}</div>
              </div>
              {iss.action && <Button size="sm" variant="ghost" onClick={() => onJump(iss.area.toLowerCase().includes('product') ? 'products' : iss.area.toLowerCase().includes('polic') ? 'policies' : iss.area.toLowerCase().includes('source') || iss.area.toLowerCase().includes('fresh') || iss.area.toLowerCase().includes('conflict') ? 'sources' : 'business')}>Fix</Button>}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function Stat({ label, value, ok, warn }: { label: string; value: number; ok?: boolean; warn?: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-md bg-muted/40 px-2.5 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('font-medium', warn ? 'text-warning' : ok ? 'text-success' : 'text-muted-foreground')}>{value}</span>
    </div>
  )
}

// ============ shared ============
function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}
function EmptyState({ icon: Icon, text }: { icon: any; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="size-10 rounded-lg bg-muted flex items-center justify-center text-muted-foreground mb-2"><Icon className="size-5" /></div>
      <p className="text-sm text-muted-foreground max-w-xs">{text}</p>
    </div>
  )
}

function computeFreshness(fetchedAt: string | null | undefined): { label: string; cls: string; dot: string } | null {
  if (!fetchedAt) return null
  const days = (Date.now() - new Date(fetchedAt).getTime()) / (1000 * 60 * 60 * 24)
  if (days < 1) return { label: 'fresh', cls: 'text-success', dot: 'bg-success' }
  if (days < 7) return { label: `${Math.floor(days)}d ago`, cls: 'text-muted-foreground', dot: 'bg-muted-foreground/50' }
  if (days < 30) return { label: `${Math.floor(days)}d ago`, cls: 'text-warning', dot: 'bg-warning' }
  return { label: `${Math.floor(days)}d ago · stale`, cls: 'text-destructive', dot: 'bg-destructive' }
}

async function refreshSource(wsId: string, source: ContextSource, onSaved: () => void) {
  if (source.type !== 'website' || !source.uri) { toast.error('Only website sources can be refreshed'); return }
  toast.success('Re-fetching source…')
  try {
    const r = await api.context.ingest(wsId, { mode: 'website', url: source.uri }) as any
    if (r.error) toast.error(r.error); else toast.success(`Refreshed: ${r.created?.policies ?? 0} policies, ${r.created?.faqs ?? 0} FAQs`)
    onSaved()
  } catch (e: any) { toast.error(e.message) }
}

async function changePriority(wsId: string, source: ContextSource, delta: number, onSaved: () => void) {
  try {
    const newPriority = Math.max(0, Math.min(100, (source.priority ?? 50) + delta))
    await api.context.upsert(wsId, { action: 'source', source: { id: source.id, name: source.name, type: source.type, uri: source.uri, priority: newPriority, notes: source.notes, status: source.status } })
    toast.success(delta > 0 ? 'Priority increased' : 'Priority decreased')
    onSaved()
  } catch (e: any) { toast.error(e.message) }
}
