'use client'

import { useEffect, useRef, useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import type { Conversation, Message } from '@/lib/types'
import { ConversationAnalytics } from '@/components/conversation-analytics'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'
import {
  MessagesSquare, Search, Bot, User, Headset, ArrowLeft, Send, Loader2,
  Database, Link2, ThumbsUp, ThumbsDown, Hand, Sparkles, CheckCircle2, Clock,
  AlertOctagon, RefreshCw, ChevronDown, ChevronRight, Download, Filter, History,
  Copy, Check,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type QuickFilter = 'all' | 'ai' | 'human' | 'escalated' | 'active'

export function ConversationsView() {
  const wsId = useWorkspaceId()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [active, setActive] = useState<Conversation | null>(null)
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<string>('all')
  const [quick, setQuick] = useState<QuickFilter>('all')

  async function load() {
    if (!wsId) return
    setLoading(true)
    try { const d = await api.conversations.list(wsId); setConversations(d.conversations) }
    catch (e: any) { toast.error(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId])

  const filtered = conversations.filter((c) => {
    if (filter !== 'all' && c.status !== filter) return false
    if (quick === 'ai' && c.handledBy !== 'ai') return false
    if (quick === 'human' && c.handledBy !== 'human') return false
    if (quick === 'escalated' && c.status !== 'escalated') return false
    if (quick === 'active' && c.status !== 'active') return false
    if (q && !`${c.title} ${c.customer?.name ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  })

  const quickFilters: Array<{ id: QuickFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: conversations.length },
    { id: 'active', label: 'Active', count: conversations.filter((c) => c.status === 'active').length },
    { id: 'escalated', label: 'Escalated', count: conversations.filter((c) => c.status === 'escalated').length },
    { id: 'ai', label: 'AI handling', count: conversations.filter((c) => c.handledBy === 'ai').length },
    { id: 'human', label: 'Human', count: conversations.filter((c) => c.handledBy === 'human').length },
  ]

  const doExport = (format: 'csv' | 'json') => {
    if (!wsId) return
    window.open(api.conversations.exportUrl(wsId, format), '_blank')
    toast.success(`Exporting conversations as ${format.toUpperCase()}`)
  }

  if (!wsId) return null

  return (
    <div className="h-[calc(100vh-3.5rem-2.5rem)] flex">
      {/* List */}
      <aside className={cn('w-full md:w-80 shrink-0 border-r flex flex-col', active && 'hidden md:flex')}>
        <div className="p-3 border-b space-y-2">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-semibold flex items-center gap-2"><MessagesSquare className="size-4 text-primary" /> Conversations</h1>
            <div className="flex items-center gap-0.5">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon" variant="ghost" className="size-7" title="Export"><Download className="size-3.5" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => doExport('csv')}>Export all as CSV</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => doExport('json')}>Export all as JSON</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button size="icon" variant="ghost" className="size-7" onClick={load} title="Refresh"><RefreshCw className={cn('size-3.5', loading && 'animate-spin')} /></Button>
            </div>
          </div>
          <div className="relative">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-8 pl-8 text-sm" />
          </div>
          {/* Quick filter chips */}
          <div className="flex gap-1 overflow-x-auto scroll-thin pb-0.5">
            {quickFilters.map((f) => (
              <button
                key={f.id}
                onClick={() => setQuick(f.id)}
                className={cn(
                  'shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition',
                  quick === f.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/70'
                )}
              >
                {f.label}
                <span className={cn('text-[9px] rounded-full px-1', quick === f.id ? 'bg-primary-foreground/20' : 'bg-background/60')}>{f.count}</span>
              </button>
            ))}
          </div>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="escalated">Escalated</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="closed">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 overflow-y-auto scroll-thin">
          {filtered.length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">No conversations yet.</div>}
          {filtered.map((c) => (
            <button key={c.id} onClick={async () => { const d = await api.conversations.get(wsId, c.id); setActive(d.conversation) }}
              className={cn('w-full text-left p-3 border-b hover:bg-muted/40 transition flex items-start gap-2.5')}>
              <Avatar className="size-9 mt-0.5"><AvatarFallback className="bg-muted text-xs">{(c.customer?.name ?? c.customer?.email ?? 'C')[0]?.toUpperCase()}</AvatarFallback></Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium truncate">{c.customer?.name ?? 'Anonymous'}</span>
                  <span className="text-[10px] text-muted-foreground shrink-0">{timeAgo(c.updatedAt)}</span>
                </div>
                <div className="text-xs text-muted-foreground truncate">{c.title ?? 'Conversation'}</div>
                <div className="flex items-center gap-1.5 mt-1">
                  <StatusBadge status={c.status} />
                  <HandledBadge handledBy={c.handledBy} />
                </div>
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Detail */}
      <section className={cn('flex-1 flex flex-col min-w-0', !active && 'hidden md:flex')}>
        {!active ? (
          <div className="flex-1 flex items-center justify-center p-6 overflow-y-auto scroll-thin">
            <div className="w-full max-w-md">
              <ConversationAnalytics />
              <div className="text-center text-sm text-muted-foreground mt-4">
                <MessagesSquare className="size-8 mx-auto mb-2 opacity-40" />
                Select a conversation to view details
              </div>
            </div>
          </div>
        ) : (
          <ConversationDetail key={active.id} conversation={active} wsId={wsId} onBack={() => setActive(null)} onUpdate={async () => { const d = await api.conversations.get(wsId, active.id); setActive(d.conversation) }} />
        )}
      </section>
    </div>
  )
}

function ConversationDetail({ conversation: c, wsId, onBack, onUpdate }: { conversation: Conversation; wsId: string; onBack: () => void; onUpdate: () => void }) {
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const [simMsg, setSimMsg] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }) }, [c.messages?.length])

  const takeover = async () => { await api.conversations.action(wsId, { conversationId: c.id, action: 'takeover' }); toast.success('You took over'); onUpdate() }
  const release = async () => { await api.conversations.action(wsId, { conversationId: c.id, action: 'release' }); toast.success('Released to AI'); onUpdate() }
  const resolve = async () => { await api.conversations.action(wsId, { conversationId: c.id, action: 'resolve' }); toast.success('Resolved'); onUpdate() }

  // Keyboard shortcuts: R=resolve, T=takeover, H=focus human reply
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable
      if (isInput) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'r' && c.status !== 'resolved') { e.preventDefault(); resolve() }
      else if (k === 't' && c.handledBy !== 'human') { e.preventDefault(); takeover() }
      else if (k === 'h') { e.preventDefault(); const ta = document.querySelector('textarea[placeholder*="Reply as support staff"]') as HTMLTextAreaElement; ta?.focus() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [c.id, c.status, c.handledBy])
  const sendHuman = async () => {
    if (!reply.trim()) return
    setSending(true)
    try { await api.conversations.action(wsId, { conversationId: c.id, action: 'reply', content: reply.trim() }); setReply(''); onUpdate() }
    catch (e: any) { toast.error(e.message) } finally { setSending(false) }
  }
  const simulate = async () => {
    if (!simMsg.trim()) return
    setSending(true)
    try { await api.conversations.send(wsId, c.id, simMsg.trim()); setSimMsg(''); onUpdate() }
    catch (e: any) { toast.error(e.message) } finally { setSending(false) }
  }

  return (
    <>
      {/* Header */}
      <div className="h-12 border-b flex items-center gap-2 px-3 shrink-0">
        <Button size="icon" variant="ghost" className="size-8 md:hidden" onClick={onBack}><ArrowLeft className="size-4" /></Button>
        <Avatar className="size-7"><AvatarFallback className="bg-muted text-xs">{(c.customer?.name ?? 'C')[0]?.toUpperCase()}</AvatarFallback></Avatar>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate">{c.customer?.name ?? 'Anonymous customer'}</div>
          <div className="text-[10px] text-muted-foreground truncate">{c.title}</div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="size-7" title="Export conversation"><Download className="size-3.5" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => window.open(api.conversations.exportUrl(wsId, 'csv', c.id), '_blank')}>Export as CSV</DropdownMenuItem>
            <DropdownMenuItem onClick={() => window.open(api.conversations.exportUrl(wsId, 'json', c.id), '_blank')}>Export as JSON</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <StatusBadge status={c.status} />
        <HandledBadge handledBy={c.handledBy} />
      </div>

      <div className="flex-1 flex min-h-0">
        {/* Messages */}
        <div className="flex-1 flex flex-col min-w-0">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 scroll-thin bg-muted/20">
            {c.escalationReason && (
              <div className="rounded-lg border border-warning/30 bg-warning/5 p-2.5 text-xs flex items-start gap-2">
                <AlertOctagon className="size-3.5 text-warning mt-0.5 shrink-0" />
                <div><span className="font-medium text-warning">Escalated:</span> <span className="text-muted-foreground">{c.escalationReason}</span></div>
              </div>
            )}
            {c.messages?.map((m) => <MessageBubble key={m.id} m={m} wsId={wsId} onFeedback={onUpdate} />)}
          </div>

          {/* Composer */}
          <div className="border-t p-3 shrink-0 space-y-2">
            {c.handledBy === 'human' ? (
              <>
                <div className="flex items-end gap-2">
                  <Textarea value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendHuman() } }} placeholder="Reply as support staff…" className="min-h-[40px] max-h-24 resize-none text-sm" rows={1} />
                  <Button onClick={sendHuman} disabled={sending || !reply.trim()} size="icon" className="h-9 w-9">{sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}</Button>
                </div>
                <div className="flex gap-2 items-center">
                  <Button size="sm" variant="outline" onClick={release}><Bot className="size-3.5 mr-1.5" /> Release to AI</Button>
                  <Button size="sm" variant="ghost" onClick={resolve}><CheckCircle2 className="size-3.5 mr-1.5" /> Resolve <kbd className="ml-1 inline-flex h-4 items-center rounded border bg-muted px-1 font-mono text-[9px]">R</kbd></Button>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-lg bg-muted/40 p-2 text-xs text-muted-foreground flex items-center gap-2">
                  <Bot className="size-3.5" /> AI is handling this conversation. Take over to respond as a human.
                </div>
                <div className="flex items-end gap-2">
                  <Input value={simMsg} onChange={(e) => setSimMsg(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && simulate()} placeholder="Simulate a customer message (for testing)…" className="text-sm" />
                  <Button onClick={simulate} disabled={sending || !simMsg.trim()} size="icon" variant="outline" className="h-9 w-9">{sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}</Button>
                </div>
                <Button size="sm" onClick={takeover}><Hand className="size-3.5 mr-1.5" /> Take over <kbd className="ml-1 inline-flex h-4 items-center rounded border border-primary-foreground/30 bg-primary-foreground/10 px-1 font-mono text-[9px]">T</kbd></Button>
              </>
            )}
          </div>
        </div>

        {/* Context panel */}
        <aside className="hidden lg:flex w-72 shrink-0 border-l flex-col bg-background">
          <div className="h-12 border-b flex items-center px-3 gap-2 shrink-0">
            <Database className="size-4 text-primary" />
            <span className="text-sm font-medium">Context inspection</span>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-3 scroll-thin">
            <div className="rounded-lg border p-2.5">
              <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1.5">Customer</div>
              <div className="text-sm font-medium flex items-center gap-2">
                {c.customer?.name ?? 'Anonymous'}
                {c.customer?.email && <Badge variant="secondary" className="text-[9px]">{c.customer.email}</Badge>}
              </div>
              <div className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1"><Clock className="size-2.5" /> Customer since {c.customer ? new Date(c.createdAt).toLocaleDateString() : '—'}</div>
            </div>
            <CustomerHistoryPanel wsId={wsId} customerId={c.customer?.id} currentConvId={c.id} />
            <div className="rounded-lg border p-2.5">
              <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1.5">Agent</div>
              <div className="text-sm">{c.agent?.name ?? '—'}</div>
            </div>
            <div className="rounded-lg border p-2.5">
              <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1.5">Status</div>
              <div className="flex items-center gap-2"><StatusBadge status={c.status} /> <HandledBadge handledBy={c.handledBy} /></div>
              <div className="text-[10px] text-muted-foreground mt-1.5 flex items-center gap-1"><Clock className="size-3" /> Updated {timeAgo(c.updatedAt)}</div>
            </div>
            <ContextSummary messages={c.messages ?? []} />
          </div>
        </aside>
      </div>
    </>
  )
}

function MessageBubble({ m, wsId, onFeedback }: { m: Message; wsId: string; onFeedback: () => void }) {
  const [showCtx, setShowCtx] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const ctx = safe(m.contextUsed)
  const sources = safe(m.sourcesUsed)

  if (m.role === 'system') return <div className="text-center text-[10px] text-muted-foreground py-1">{m.content}</div>

  const isAI = m.role === 'ai'
  const isHuman = m.role === 'human'
  const isCustomer = m.role === 'customer'

  const copyMessage = () => {
    navigator.clipboard.writeText(m.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className={cn('group flex animate-fade-in-up gap-2', isCustomer ? 'justify-start' : 'justify-end')}>
      <div className={cn('max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed', isCustomer ? 'bg-muted rounded-bl-sm' : isAI ? 'bg-primary text-primary-foreground rounded-br-sm' : 'bg-violet-accent text-white rounded-br-sm')}>
        <div className="flex items-center gap-1.5 mb-0.5 text-[10px] opacity-80">
          {isCustomer && <><User className="size-2.5" /> Customer</>}
          {isAI && <><Bot className="size-2.5" /> AI</>}
          {isHuman && <><Headset className="size-2.5" /> Support staff</>}
          <span className="opacity-60">· {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div className="whitespace-pre-wrap">{m.content}</div>
        {isAI && (ctx || sources || m.decision) && (
          <div className="mt-1.5 pt-1.5 border-t border-white/15">
            <button onClick={() => setShowCtx((s) => !s)} className="text-[10px] opacity-80 hover:opacity-100 flex items-center gap-1">
              {showCtx ? <ChevronDown className="size-2.5" /> : <ChevronRight className="size-2.5" />} Why this answer?
            </button>
            {showCtx && (
              <div className="mt-1.5 space-y-1.5 text-[10px] opacity-90">
                {m.decision && <div><span className="opacity-70">Decision:</span> <span className="capitalize">{m.decision}</span></div>}
                {ctx?.products?.length > 0 && <div><span className="opacity-70">Products:</span> {ctx.products.join(', ')}</div>}
                {ctx?.policies?.length > 0 && <div><span className="opacity-70">Policies:</span> {ctx.policies.join(', ')}</div>}
                {ctx?.rules?.length > 0 && <div><span className="opacity-70">Rules:</span> {ctx.rules.join(', ')}</div>}
                {ctx?.conflicts?.length > 0 && <div className="text-warning">⚠ Conflict: {ctx.conflicts.join(', ')}</div>}
                {sources?.length > 0 && <div><span className="opacity-70 flex items-center gap-1"><Link2 className="size-2.5" /> Sources:</span> {sources.map((s: any) => s.name).join(', ')}</div>}
              </div>
            )}
          </div>
        )}
        <div className="mt-1.5 flex items-center gap-1">
          <button onClick={copyMessage} className="size-5 rounded hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center opacity-0 group-hover:opacity-70 transition" title="Copy message" aria-label="Copy message">
            {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
          </button>
          {isAI && (
            <>
              <button onClick={() => setFeedbackOpen(true)} className={cn('size-5 rounded hover:bg-white/20 flex items-center justify-center', m.feedback?.rating === 'helpful' && 'bg-white/20')}>
                <ThumbsUp className="size-3" />
              </button>
              <button onClick={() => setFeedbackOpen(true)} className={cn('size-5 rounded hover:bg-white/20 flex items-center justify-center', m.feedback?.rating === 'needs_improvement' && 'bg-white/20')}>
                <ThumbsDown className="size-3" />
              </button>
              {m.feedback?.rating && <span className="text-[9px] opacity-70">{m.feedback.rating === 'helpful' ? 'Helpful' : 'Needs work'}</span>}
            </>
          )}
        </div>
      </div>
      {isAI && feedbackOpen && <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} messageId={m.id} wsId={wsId} existing={m.feedback} onSaved={onFeedback} />}
    </div>
  )
}

function FeedbackDialog({ open, onOpenChange, messageId, wsId, existing, onSaved }: any) {
  const [rating, setRating] = useState<'helpful' | 'needs_improvement'>(existing?.rating ?? 'helpful')
  const [reasons, setReasons] = useState<string[]>(existing?.reasons ? safe(existing.reasons) : [])
  const [note, setNote] = useState(existing?.note ?? '')
  const [saving, setSaving] = useState(false)
  const reasonOptions = ['incorrect product information', 'wrong policy', 'missing context', 'should have escalated', 'poor response', 'other']

  const toggle = (r: string) => setReasons((s) => s.includes(r) ? s.filter((x) => x !== r) : [...s, r])

  const save = async () => {
    setSaving(true)
    try { await api.conversations.feedback(wsId, { messageId, rating, reasons, note }); toast.success('Feedback recorded'); onOpenChange(false); onSaved() }
    catch (e: any) { toast.error(e.message) } finally { setSaving(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent aria-describedby={undefined} className="max-w-md">
      <DialogHeader><DialogTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> AI response feedback</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => setRating('helpful')} className={cn('rounded-lg border p-3 text-left', rating === 'helpful' ? 'border-success bg-success/5' : 'hover:bg-muted')}><ThumbsUp className="size-4 text-success mb-1" /><div className="text-sm font-medium">Helpful</div></button>
          <button onClick={() => setRating('needs_improvement')} className={cn('rounded-lg border p-3 text-left', rating === 'needs_improvement' ? 'border-warning bg-warning/5' : 'hover:bg-muted')}><ThumbsDown className="size-4 text-warning mb-1" /><div className="text-sm font-medium">Needs improvement</div></button>
        </div>
        {rating === 'needs_improvement' && (
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">What went wrong?</Label>
            <div className="flex flex-wrap gap-1.5">
              {reasonOptions.map((r) => <button key={r} onClick={() => toggle(r)} className={cn('rounded-full border px-2.5 py-1 text-xs', reasons.includes(r) ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>{r}</button>)}
            </div>
          </div>
        )}
        <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Note (optional)</Label><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      </div>
      <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button onClick={save} disabled={saving}>{saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Save feedback</Button></DialogFooter>
    </DialogContent></Dialog>
  )
}

function ContextSummary({ messages }: { messages: Message[] }) {
  const aiMsgs = messages.filter((m) => m.role === 'ai' && m.contextUsed)
  if (aiMsgs.length === 0) return null
  const allProducts = new Set<string>(); const allPolicies = new Set<string>(); const allSources = new Set<string>()
  aiMsgs.forEach((m) => { const c = safe(m.contextUsed); (c?.products || []).forEach((p: string) => allProducts.add(p)); (c?.policies || []).forEach((p: string) => allPolicies.add(p)); (safe(m.sourcesUsed) || []).forEach((s: any) => allSources.add(s.name)) })
  return (
    <div className="rounded-lg border p-2.5">
      <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1.5">Context used in this chat</div>
      {allProducts.size > 0 && <div className="mb-1.5"><div className="text-[10px] text-muted-foreground">Products</div><div className="text-xs">{Array.from(allProducts).join(', ')}</div></div>}
      {allPolicies.size > 0 && <div className="mb-1.5"><div className="text-[10px] text-muted-foreground">Policies</div><div className="text-xs">{Array.from(allPolicies).join(', ')}</div></div>}
      {allSources.size > 0 && <div><div className="text-[10px] text-muted-foreground">Sources</div><div className="text-xs">{Array.from(allSources).join(', ')}</div></div>}
      {allProducts.size === 0 && allPolicies.size === 0 && <div className="text-xs text-muted-foreground">No specific context yet.</div>}
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const cfg: Record<string, { label: string; cls: string }> = {
    active: { label: 'Active', cls: 'bg-success/15 text-success' },
    escalated: { label: 'Escalated', cls: 'bg-warning/15 text-warning' },
    resolved: { label: 'Resolved', cls: 'bg-muted text-muted-foreground' },
    closed: { label: 'Closed', cls: 'bg-muted text-muted-foreground' },
  }
  const c = cfg[status] ?? { label: status, cls: 'bg-muted' }
  return <Badge variant="secondary" className={cn('text-[10px]', c.cls)}>{c.label}</Badge>
}
function HandledBadge({ handledBy }: { handledBy: string }) {
  return <Badge variant="outline" className="text-[10px] gap-1">{handledBy === 'ai' ? <><Bot className="size-2.5" /> AI</> : <><Headset className="size-2.5" /> Human</>}</Badge>
}
function timeAgo(d: string) {
  const diff = Date.now() - new Date(d).getTime()
  const m = Math.floor(diff / 60000); if (m < 1) return 'now'; if (m < 60) return `${m}m`
  const h = Math.floor(m / 60); if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}
function safe(s: string | null | undefined): any { if (!s) return null; try { return JSON.parse(s) } catch { return null } }

function CustomerHistoryPanel({ wsId, customerId, currentConvId }: { wsId: string; customerId?: string | null; currentConvId: string }) {
  const [history, setHistory] = useState<Conversation[]>([])
  const [loading, setLoading] = useState(!!customerId)

  useEffect(() => {
    if (!customerId) return
    let cancelled = false
    api.conversations.list(wsId).then((d) => {
      if (cancelled) return
      setHistory(d.conversations.filter((c) => c.customer?.id === customerId && c.id !== currentConvId))
    }).catch(() => {}).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [wsId, customerId, currentConvId])

  if (!customerId) return null

  return (
    <div className="rounded-lg border p-2.5">
      <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1.5 flex items-center gap-1">
        <History className="size-3" /> Conversation history
      </div>
      {loading ? (
        <div className="text-[10px] text-muted-foreground">Loading…</div>
      ) : history.length === 0 ? (
        <div className="text-[10px] text-muted-foreground/70 italic">No previous conversations.</div>
      ) : (
        <div className="space-y-1">
          {history.map((h) => (
            <div key={h.id} className="flex items-center gap-1.5 text-[10px] py-1">
              <StatusBadge status={h.status} />
              <span className="flex-1 truncate text-muted-foreground">{h.title}</span>
              <span className="text-muted-foreground/70 shrink-0">{timeAgo(h.updatedAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
