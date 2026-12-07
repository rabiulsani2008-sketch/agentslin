'use client'

import { useState } from 'react'
import { useApp } from '@/lib/store'
import { Wordmark } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { toast } from 'sonner'
import { ArrowRight, Building2, Briefcase, Sparkles } from 'lucide-react'

export function OnboardingScreen() {
  const { user, refreshWorkspaces, setView, demo } = useApp()
  const [step, setStep] = useState<'who' | 'name'>('who')
  const [ownerType, setOwnerType] = useState<'business' | 'client'>('business')
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)

  const create = async () => {
    if (!name.trim()) {
      toast.error('Please enter a business name')
      return
    }
    setLoading(true)
    try {
      const { api } = await import('@/lib/api-client')
      await api.workspaces.create(name.trim(), ownerType)
      await refreshWorkspaces()
      toast.success('Workspace created')
      setView('home')
    } catch (e: any) {
      toast.error(e.message || 'Could not create workspace')
    } finally {
      setLoading(false)
    }
  }

  const loadDemo = async () => {
    setLoading(true)
    try {
      await demo()
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="h-14 border-b flex items-center px-4 sm:px-6">
        <Wordmark />
      </header>
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-semibold tracking-tight">Welcome{user?.name ? `, ${user.name.split(' ')[0]}` : ''}!</h1>
            <p className="text-sm text-muted-foreground mt-1">Let&apos;s set up your first workspace.</p>
          </div>

          <Card>
            <CardContent className="p-6">
              {step === 'who' && (
                <div className="space-y-4">
                  <Label>Who are you setting this up for?</Label>
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => { setOwnerType('business'); setStep('name') }}
                      className="rounded-xl border p-5 text-left hover:bg-muted/40 transition group">
                      <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3 group-hover:scale-105 transition">
                        <Building2 className="size-5" />
                      </div>
                      <div className="font-medium">My Business</div>
                      <div className="text-xs text-muted-foreground mt-0.5">I run this business</div>
                    </button>
                    <button onClick={() => { setOwnerType('client'); setStep('name') }}
                      className="rounded-xl border p-5 text-left hover:bg-muted/40 transition group">
                      <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3 group-hover:scale-105 transition">
                        <Briefcase className="size-5" />
                      </div>
                      <div className="font-medium">A Client / Business</div>
                      <div className="text-xs text-muted-foreground mt-0.5">I implement for others</div>
                    </button>
                  </div>
                  <div className="pt-2">
                    <Button variant="outline" className="w-full" onClick={loadDemo} disabled={loading}>
                      <Sparkles className="size-4 mr-2" /> Or explore the demo workspace first
                    </Button>
                  </div>
                </div>
              )}

              {step === 'name' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="wsname">{ownerType === 'client' ? 'Client business name' : 'Your business name'}</Label>
                    <Input id="wsname" autoFocus value={name} onChange={(e) => setName(e.target.value)}
                      placeholder={ownerType === 'client' ? 'e.g. ABC Fashion' : 'e.g. Samsung Bangladesh'} onKeyDown={(e) => e.key === 'Enter' && create()} />
                    <p className="text-xs text-muted-foreground">You can connect business information right after this step.</p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setStep('who')}>Back</Button>
                    <Button onClick={create} disabled={loading} className="flex-1">
                      {loading ? 'Creating…' : 'Create workspace'} <ArrowRight className="size-4 ml-2" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
      <footer className="h-10 border-t flex items-center justify-center text-xs text-muted-foreground">
        © AgentsLIN — AI Customer Support Platform
      </footer>
    </div>
  )
}
