'use client'

import { useEffect, useState } from 'react'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { Users, UserPlus, Trash2, Crown, Shield, Wrench, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function TeamView() {
  const wsId = useWorkspaceId()
  const [members, setMembers] = useState<any[]>([])
  const [canManage, setCanManage] = useState(false)
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState('manager')
  const [inviting, setInviting] = useState(false)

  async function load() {
    if (!wsId) return
    try { const d = await api.team.get(wsId); setMembers(d.members); setCanManage(d.canManage) }
    catch (e: any) { toast.error(e.message) }
  }
  useEffect(() => { load() }, [wsId])

  const invite = async () => {
    setInviting(true)
    try { await api.team.invite(wsId!, { email, name, role }); toast.success('Invited'); setOpen(false); setEmail(''); setName(''); load() }
    catch (e: any) { toast.error(e.message) } finally { setInviting(false) }
  }
  const updateRole = async (memberId: string, newRole: string) => { try { await api.team.update(wsId!, { memberId, role: newRole }); load() } catch (e: any) { toast.error(e.message) } }
  const remove = async (memberId: string) => { try { await api.team.update(wsId!, { memberId, remove: true }); toast.success('Removed'); load() } catch (e: any) { toast.error(e.message) } }

  if (!wsId) return null

  const roleCfg: Record<string, { icon: any; color: string }> = {
    owner: { icon: Crown, color: 'text-warning' },
    manager: { icon: Shield, color: 'text-primary' },
    implementer: { icon: Wrench, color: 'text-violet-accent' },
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2"><Users className="size-5 text-primary" /> Team</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Invite people to collaborate on this workspace. Permissions are enforced server-side.</p>
        </div>
        {canManage && <Button size="sm" onClick={() => setOpen(true)}><UserPlus className="size-4 mr-1.5" /> Invite</Button>}
      </div>

      <Card className="mt-5">
        <CardContent className="p-0">
          <div className="divide-y">
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-3 p-3.5">
                <Avatar className="size-9"><AvatarFallback className="bg-muted text-xs">{m.user.name?.[0]?.toUpperCase() ?? m.user.email[0]?.toUpperCase()}</AvatarFallback></Avatar>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{m.user.name} {m.role === 'owner' && <Crown className="size-3 inline text-warning ml-1" />}</div>
                  <div className="text-xs text-muted-foreground truncate">{m.user.email}</div>
                </div>
                {canManage && m.role !== 'owner' ? (
                  <Select value={m.role} onValueChange={(v) => updateRole(m.id, v)}>
                    <SelectTrigger className="w-32 h-8 text-xs capitalize"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manager">Manager</SelectItem>
                      <SelectItem value="implementer">Implementer</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Badge variant="secondary" className="capitalize text-[10px] gap-1">{(() => { const I = roleCfg[m.role]?.icon ?? Users; return <><I className={cn('size-2.5', roleCfg[m.role]?.color)} /> {m.role}</> })()}</Badge>
                )}
                {canManage && m.role !== 'owner' && <Button size="icon" variant="ghost" className="size-7 text-destructive" onClick={() => remove(m.id)}><Trash2 className="size-3.5" /></Button>}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="mt-4 grid sm:grid-cols-3 gap-3">
        <RoleCard icon={Crown} title="Owner" desc="Full access, can manage team and billing." color="text-warning" />
        <RoleCard icon={Shield} title="Manager" desc="Can edit context, agent, and deploy." color="text-primary" />
        <RoleCard icon={Wrench} title="Implementer" desc="Can configure and deploy, limited account access." color="text-violet-accent" />
      </div>

      <Dialog open={open} onOpenChange={setOpen}><DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader><DialogTitle>Invite team member</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@business.com" /></div>
          <div className="space-y-1.5"><Label>Name (optional)</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Role</Label>
            <Select value={role} onValueChange={setRole}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="manager">Manager</SelectItem><SelectItem value="implementer">Implementer</SelectItem></SelectContent></Select>
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={invite} disabled={inviting || !email}>{inviting ? <Loader2 className="size-4 mr-2 animate-spin" /> : null} Invite</Button></DialogFooter>
      </DialogContent></Dialog>
    </div>
  )
}

function RoleCard({ icon: Icon, title, desc, color }: { icon: any; title: string; desc: string; color: string }) {
  return <div className="rounded-xl border p-3.5"><Icon className={cn('size-4 mb-1.5', color)} /><div className="text-sm font-medium">{title}</div><div className="text-xs text-muted-foreground mt-0.5">{desc}</div></div>
}
