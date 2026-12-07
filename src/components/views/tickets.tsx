'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { Ticket as TicketIcon, Plus, Loader2, Filter, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'

const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-muted text-muted-foreground',
  normal: 'bg-primary/10 text-primary',
  high: 'bg-warning/15 text-warning',
  urgent: 'bg-destructive/10 text-destructive',
}
const STATUS_COLORS: Record<string, string> = {
  open: 'bg-success/15 text-success',
  pending: 'bg-warning/15 text-warning',
  resolved: 'bg-muted text-muted-foreground',
  closed: 'bg-muted text-muted-foreground',
}

export function TicketsView() {
  const wsId = useWorkspaceId()
  const [tickets, setTickets] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [creating, setCreating] = useState(false)
  const [subject, setSubject] = useState('')
  const [priority, setPriority] = useState('normal')

  async function load() {
    if (!wsId) return
    setLoading(true)
    try { const d = await api.tickets.list(wsId, filter); setTickets(d.tickets) }
    catch (e: any) { toast.error(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [wsId, filter])

  const create = async () => {
    if (!subject.trim()) return
    try {
      await api.tickets.save(wsId!, { subject: subject.trim(), priority })
      toast.success('Ticket created')
      setSubject(''); setPriority('normal'); setCreating(false); load()
    } catch (e: any) { toast.error(e.message) }
  }

  if (!wsId) return null

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
            <TicketIcon className="size-5 text-primary" /> Tickets
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Track and resolve customer issues with priority and assignment.</p>
        </div>
        <Button size="sm" onClick={() => setCreating(true)}><Plus className="size-4 mr-1.5" /> New ticket</Button>
      </div>

      <div className="flex items-center gap-2 mt-4 mb-4">
        <Filter className="size-3.5 text-muted-foreground" />
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-36 h-8 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All tickets</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">{tickets.length} ticket(s)</span>
      </div>

      {loading ? (
        <div className="space-y-2">{[0,1,2].map((i) => <div key={i} className="h-14 rounded-lg skeleton" />)}</div>
      ) : tickets.length === 0 ? (
        <Card><CardContent className="p-10 text-center">
          <TicketIcon className="size-8 mx-auto text-muted-foreground/40 mb-2" />
          <h3 className="text-sm font-medium">No tickets</h3>
          <p className="text-xs text-muted-foreground mt-1">Create a ticket to track a customer issue.</p>
        </CardContent></Card>
      ) : (
        <div className="rounded-xl border divide-y">
          {tickets.map((t) => (
            <div key={t.id} className="flex items-center gap-3 p-3.5 hover:bg-muted/30">
              <div className={cn('size-2 rounded-full', PRIORITY_COLORS[t.priority]?.replace('bg-', 'bg-').replace('/10','').replace('/15','') || 'bg-muted')} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{t.subject}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                  <Badge variant="secondary" className={cn('text-[9px]', STATUS_COLORS[t.status])}>{t.status}</Badge>
                  <Badge variant="secondary" className={cn('text-[9px] capitalize', PRIORITY_COLORS[t.priority])}>{t.priority}</Badge>
                  <span className="flex items-center gap-0.5"><Clock className="size-2.5" /> {new Date(t.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
              <Select value={t.status} onValueChange={async (v) => { await api.tickets.save(wsId, { id: t.id, status: v }); load() }}>
                <SelectTrigger className="w-28 h-7 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent aria-describedby={undefined} className="max-w-md">
          <DialogHeader><DialogTitle>New ticket</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Subject</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Customer refund request for order #1234" onKeyDown={(e) => e.key === 'Enter' && create()} /></div>
            <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setCreating(false)}>Cancel</Button><Button onClick={create} disabled={!subject.trim()}>Create ticket</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
