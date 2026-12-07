'use client'

import { useEffect, useState } from 'react'
import { useApp, useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { Building2, Plus, Bot, Rocket, MessagesSquare, Database, Loader2, Briefcase, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export function WorkspacesView() {
  const { workspaces, currentWorkspace, setWorkspace, refreshWorkspaces, setView } = useApp()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [ownerType, setOwnerType] = useState<'business' | 'client'>('client')
  const [creating, setCreating] = useState(false)

  const create = async () => {
    if (!name.trim()) return
    setCreating(true)
    try { await api.workspaces.create(name.trim(), ownerType); await refreshWorkspaces(); toast.success('Workspace created'); setOpen(false); setName('') }
    catch (e: any) { toast.error(e.message) } finally { setCreating(false) }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2"><Building2 className="size-5 text-primary" /> Workspaces</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Switch between your business and client workspaces. Each is fully isolated.</p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}><Plus className="size-4 mr-1.5" /> New workspace</Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-5">
        {workspaces.map((w) => (
          <Card key={w.id} className={cn('cursor-pointer hover:shadow-sm transition', w.id === currentWorkspace?.id && 'ring-1 ring-primary')} onClick={() => setWorkspace(w.id)}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between mb-2">
                <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  {w.ownerType === 'client' ? <Briefcase className="size-5" /> : <Building2 className="size-5" />}
                </div>
                {w.isDemo && <Badge variant="secondary" className="text-[10px]">Demo</Badge>}
              </div>
              <div className="font-medium text-sm truncate">{w.name}</div>
              <div className="text-xs text-muted-foreground capitalize mb-3">{w.role} · {w.ownerType}</div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <Stat icon={Database} label="Context" value={w.productCount > 0 ? `${w.productCount} products` : 'Empty'} ok={w.productCount > 0} />
                <Stat icon={Bot} label="Agent" value={w.agentStatus === 'published' ? 'Live' : w.agentStatus === 'none' ? 'None' : 'Draft'} ok={w.agentStatus === 'published'} />
                <Stat icon={Rocket} label="Widget" value={w.deploymentStatus === 'published' ? 'Live' : 'Off'} ok={w.deploymentStatus === 'published'} />
                <Stat icon={MessagesSquare} label="Chats" value={`${w.conversationCount}`} ok={w.conversationCount > 0} />
              </div>
              <Button variant="ghost" size="sm" className="w-full mt-3" onClick={(e) => { e.stopPropagation(); setWorkspace(w.id); setView('home') }}>Open <ArrowRight className="size-3.5 ml-1" /></Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}><DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader><DialogTitle>New workspace</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Who is this for?</Label>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setOwnerType('business')} className={cn('rounded-lg border p-3 text-left', ownerType === 'business' ? 'border-primary bg-primary/5' : 'hover:bg-muted')}><Building2 className="size-4 mb-1 text-primary" /><div className="text-sm font-medium">My Business</div></button>
              <button onClick={() => setOwnerType('client')} className={cn('rounded-lg border p-3 text-left', ownerType === 'client' ? 'border-primary bg-primary/5' : 'hover:bg-muted')}><Briefcase className="size-4 mb-1 text-primary" /><div className="text-sm font-medium">A Client</div></button>
            </div>
          </div>
          <div className="space-y-1.5"><Label>Workspace name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. ABC Fashion" onKeyDown={(e) => e.key === 'Enter' && create()} /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={create} disabled={creating || !name.trim()}>{creating ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Create</Button></DialogFooter>
      </DialogContent></Dialog>
    </div>
  )
}

function Stat({ icon: Icon, label, value, ok }: { icon: any; label: string; value: string; ok?: boolean }) {
  return <div className="flex items-center gap-1.5"><Icon className={cn('size-3', ok ? 'text-success' : 'text-muted-foreground')} /><span className="text-muted-foreground">{label}:</span> <span className="font-medium">{value}</span></div>
}
