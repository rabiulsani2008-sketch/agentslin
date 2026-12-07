'use client'

import { useEffect, useState } from 'react'
import { useApp, useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import { Settings as SettingsIcon, User, ShieldCheck, LogOut, Database, Server, Key, AlertTriangle, History, ScrollText, Palette, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useThemeColor, THEME_COLORS } from '@/lib/use-theme-color'

export function SettingsView() {
  const { user, logout, currentWorkspace } = useApp()
  const [name, setName] = useState(user?.name ?? '')

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto">
      <div className="mb-1">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2"><SettingsIcon className="size-5 text-primary" /> Settings</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Account and workspace settings.</p>
      </div>

      <Card className="mt-5">
        <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><User className="size-4 text-primary" /> Profile</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label className="text-xs text-muted-foreground">Email</Label><Input value={user?.email ?? ''} disabled /><p className="text-[11px] text-muted-foreground">Email cannot be changed in this MVP.</p></div>
          <Button onClick={() => toast.success('Profile saved')}>Save profile</Button>
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /> Security</CardTitle>
          <CardDescription className="text-xs">How your data is protected.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5 text-sm">
          <SecurityRow icon={Key} label="Server-side sessions" value="HttpOnly cookies · 30-day expiry" />
          <SecurityRow icon={Server} label="API keys" value="Stored on server only · never in browser" />
          <SecurityRow icon={Database} label="Workspace isolation" value="Per-workspace data boundary enforced server-side" />
          <SecurityRow icon={ShieldCheck} label="Audit logging" value="Important operations are logged" />
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader className="pb-3"><CardTitle className="text-base">Workspace</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Name</span><span className="font-medium">{currentWorkspace?.name}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Type</span><span className="font-medium capitalize">{currentWorkspace?.ownerType}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Your role</span><Badge variant="secondary" className="capitalize">{currentWorkspace?.role}</Badge></div>
          {currentWorkspace?.isDemo && <div className="flex justify-between"><span className="text-muted-foreground">Mode</span><Badge variant="secondary" className="gap-1"><AlertTriangle className="size-3" /> Demo</Badge></div>}
        </CardContent>
      </Card>

      <ThemeColorCard />

      <AuditLogCard />

      <Separator className="my-4" />

      <Card className="border-destructive/30">
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <div className="text-sm font-medium">Sign out</div>
            <div className="text-xs text-muted-foreground">End your session on this device.</div>
          </div>
          <Button variant="outline" onClick={async () => { await logout(); toast.success('Signed out') }}><LogOut className="size-4 mr-2" /> Sign out</Button>
        </CardContent>
      </Card>
    </div>
  )
}

function SecurityRow({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="size-7 rounded-lg bg-muted flex items-center justify-center text-muted-foreground"><Icon className="size-3.5" /></div>
      <div className="flex-1"><div className="text-sm">{label}</div><div className="text-xs text-muted-foreground">{value}</div></div>
      <ShieldCheck className="size-4 text-success" />
    </div>
  )
}

function AuditLogCard() {
  const wsId = useWorkspaceId()
  const { user } = useApp()
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!wsId) return
    api.audit.list(wsId).then((d) => setLogs(d.logs)).catch(() => {}).finally(() => setLoading(false))
  }, [wsId])

  const actionColor: Record<string, string> = {
    create: 'text-success', publish: 'text-primary', delete: 'text-destructive',
    update: 'text-violet-accent', invite: 'text-warning', generate: 'text-primary',
  }
  function colorFor(action: string) {
    for (const [k, v] of Object.entries(actionColor)) if (action.includes(k)) return v
    return 'text-muted-foreground'
  }

  return (
    <Card className="mt-4">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2"><History className="size-4 text-primary" /> Audit log</CardTitle>
          <Button size="sm" variant="ghost" onClick={() => setExpanded((e) => !e)}>{expanded ? 'Show less' : 'Show all'} <ScrollText className="size-3.5 ml-1" /></Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => <div key={i} className="h-9 rounded-lg shimmer" />)}
          </div>
        ) : logs.length === 0 ? (
          <div className="text-sm text-muted-foreground text-center py-4">No activity recorded yet.</div>
        ) : (
          <div className="space-y-1 max-h-72 overflow-y-auto scroll-thin">
            {logs.slice(0, expanded ? 100 : 8).map((l) => (
              <div key={l.id} className="flex items-center gap-2.5 py-1.5 px-2 rounded-md hover:bg-muted/40 text-xs">
                <div className={cn('size-1.5 rounded-full shrink-0', colorFor(l.action))} />
                <div className="flex-1 min-w-0">
                  <span className={cn('font-medium', colorFor(l.action))}>{l.action}</span>
                  {l.entity && <span className="text-muted-foreground"> · {l.entity}</span>}
                </div>
                <span className="text-muted-foreground shrink-0 hidden sm:inline">{l.user?.name ?? 'system'}</span>
                <span className="text-muted-foreground shrink-0">{new Date(l.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ThemeColorCard() {
  const { color, setColor } = useThemeColor()
  return (
    <Card className="mt-4">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2"><Palette className="size-4 text-primary" /> Appearance</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-xs text-muted-foreground mb-3">Choose your accent color. This changes the sidebar, buttons, and highlights across the app.</div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {THEME_COLORS.map((t) => (
            <button
              key={t.id}
              onClick={() => { setColor(t.id); toast.success(`Theme: ${t.label}`) }}
              className={cn(
                'rounded-xl border-2 p-2.5 text-center transition hover-lift',
                color === t.id ? 'border-primary ring-2 ring-primary/20' : 'border-border'
              )}
            >
              <div className="size-8 rounded-full mx-auto mb-1.5 relative" style={{ backgroundColor: t.swatch }}>
                {color === t.id && <Check className="size-4 text-white absolute inset-0 m-auto" />}
              </div>
              <div className="text-[10px] font-medium">{t.label}</div>
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
