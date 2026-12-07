'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { MessageSquareText, Plus, Pencil, Trash2, Copy, Loader2, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

const CATEGORIES = ['general', 'greeting', 'refund', 'shipping', 'product', 'escalation']

export function MacrosView() {
  const wsId = useWorkspaceId()
  const [macros, setMacros] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<any>(null)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')

  async function load() {
    if (!wsId) return
    setLoading(true)
    try { const d = await api.macros.list(wsId); setMacros(d.macros) }
    catch (e: any) { toast.error(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  const filtered = macros.filter((m) =>
    !q || m.title.toLowerCase().includes(q.toLowerCase()) || m.content.toLowerCase().includes(q.toLowerCase())
  )

  const copy = (content: string) => {
    navigator.clipboard.writeText(content)
    toast.success('Copied to clipboard')
  }

  if (!wsId) return null

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
            <MessageSquareText className="size-5 text-primary" /> Macros
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Canned responses your team can insert into conversations.</p>
        </div>
        <Button size="sm" onClick={() => { setEditing({}); setOpen(true) }}>
          <Plus className="size-4 mr-1.5" /> New macro
        </Button>
      </div>

      <div className="relative mt-4 mb-4">
        <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search macros…" className="h-9 pl-8" />
      </div>

      {loading ? (
        <div className="space-y-2">{[0,1,2].map((i) => <div key={i} className="h-16 rounded-lg skeleton" />)}</div>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="p-10 text-center">
          <MessageSquareText className="size-8 mx-auto text-muted-foreground/40 mb-2" />
          <h3 className="text-sm font-medium">No macros yet</h3>
          <p className="text-xs text-muted-foreground mt-1">Create canned responses to speed up your team's replies.</p>
        </CardContent></Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((m) => (
            <Card key={m.id} className="hover-lift">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium">{m.title}</span>
                      <Badge variant="secondary" className="text-[9px] capitalize">{m.category}</Badge>
                      {m.shortcut && <Badge variant="outline" className="text-[9px] font-mono">/{m.shortcut}</Badge>}
                      {m.usageCount > 0 && <span className="text-[10px] text-muted-foreground">used {m.usageCount}×</span>}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">{m.content}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="size-7" onClick={() => copy(m.content)} title="Copy"><Copy className="size-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="size-7" onClick={() => { setEditing(m); setOpen(true) }}><Pencil className="size-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="size-7 text-destructive" onClick={async () => { await api.macros.remove(wsId, m.id); toast.success('Deleted'); load() }}><Trash2 className="size-3.5" /></Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <MacroDialog open={open} onOpenChange={setOpen} macro={editing} wsId={wsId} onSaved={() => { setOpen(false); load() }} />
    </div>
  )
}

function MacroDialog({ open, onOpenChange, macro, wsId, onSaved }: any) {
  const [form, setForm] = useState<any>({})
  const [saving, setSaving] = useState(false)
  useEffect(() => { setForm(macro ?? {}) }, [macro])
  const save = async () => {
    setSaving(true)
    try { await api.macros.save(wsId, { ...form, id: macro?.id }); toast.success('Saved'); onSaved() }
    catch (e: any) { toast.error(e.message) } finally { setSaving(false) }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-lg">
        <DialogHeader><DialogTitle>{macro?.id ? 'Edit macro' : 'New macro'}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Title</Label><Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Refund policy explanation" /></div>
          <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Content</Label><Textarea rows={4} value={form.content || ''} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="The canned response text…" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Category</Label>
              <Select value={form.category || 'general'} onValueChange={(v) => setForm({ ...form, category: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Shortcut (optional)</Label><Input value={form.shortcut || ''} onChange={(e) => setForm({ ...form, shortcut: e.target.value })} placeholder="e.g. refund" /></div>
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={saving || !form.title || !form.content}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
