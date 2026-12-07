'use client'

import { useState } from 'react'
import { useApp } from '@/lib/store'
import { Logo } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import { ArrowRight, Check, Star, ShieldCheck, Zap, MessageSquareText } from 'lucide-react'
import { cn } from '@/lib/utils'

export function AuthScreen() {
  const { login, signup, demo, loading } = useApp()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [ownerType, setOwnerType] = useState<'business' | 'client'>('business')
  const [businessName, setBusinessName] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (mode === 'login') await login(email, password)
      else await signup({ email, password, name, ownerType, businessName })
      toast.success(mode === 'login' ? 'Welcome back!' : 'Account created!')
    } catch (err: any) {
      toast.error(err.message || 'Something went wrong')
    }
  }

  const tryDemo = async () => {
    try {
      await demo()
      toast.success('Demo workspace loaded')
    } catch (err: any) {
      toast.error(err.message || 'Could not load demo')
    }
  }

  return (
    <div className="min-h-screen flex bg-[#f5f5f5]">
      {/* Left panel — form (centered white card) */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-[440px] bg-white rounded-2xl border border-[#e5e5e5] p-8 sm:p-10" style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.03)' }}>
          {/* Logo at top */}
          <div className="flex items-center gap-2 mb-8">
            <Logo size={32} />
            <span className="font-bold text-lg tracking-tight" style={{ fontFamily: 'var(--font-inter), sans-serif', letterSpacing: '-0.03em' }}>
              Agents<span className="text-primary">LIN</span>
            </span>
          </div>

          {/* Heading */}
          <div className="mb-8">
            <h1 className="text-2xl font-semibold tracking-tight mb-1.5" style={{ fontFamily: 'var(--font-inter), sans-serif', letterSpacing: '-0.02em', color: '#111' }}>
              {mode === 'login' ? 'Sign In' : 'Sign Up'}
            </h1>
            <p className="text-sm text-[#666]">
              {mode === 'login' ? 'Continue to access your workspace' : 'Create your account to get started'}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={submit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-[11px] font-medium text-[#666] uppercase tracking-wide">Your Name</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Jane Doe" className="h-11 border-[#e5e5e5] focus:border-[#111]" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[#666] uppercase tracking-wide">Who is this for?</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setOwnerType('business')}
                      className={cn('rounded-lg border-2 p-2.5 text-left transition', ownerType === 'business' ? 'border-[#111] bg-[#111]/5' : 'border-[#e5e5e5] hover:bg-[#f5f5f5]')}>
                      <div className="text-sm font-medium text-[#111]">My Business</div>
                    </button>
                    <button type="button" onClick={() => setOwnerType('client')}
                      className={cn('rounded-lg border-2 p-2.5 text-left transition', ownerType === 'client' ? 'border-[#111] bg-[#111]/5' : 'border-[#e5e5e5] hover:bg-[#f5f5f5]')}>
                      <div className="text-sm font-medium text-[#111]">A Client</div>
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bname" className="text-[11px] font-medium text-[#666] uppercase tracking-wide">Business Name <span className="lowercase text-[#999] font-normal">(optional)</span></Label>
                  <Input id="bname" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="e.g. Samsung Bangladesh" className="h-11 border-[#e5e5e5] focus:border-[#111]" />
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-[11px] font-medium text-[#666] uppercase tracking-wide">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@business.com" className="h-11 border-[#e5e5e5] focus:border-[#111]" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[11px] font-medium text-[#666] uppercase tracking-wide">Password</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Min. 6 characters" className="h-11 border-[#e5e5e5] focus:border-[#111]" />
            </div>
            {/* Black CTA button */}
            <Button type="submit" className="w-full h-11 bg-[#111] hover:bg-[#333] text-white press-feedback border-0" disabled={loading}>
              {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
              {!loading && <ArrowRight className="size-4 ml-2" />}
            </Button>
          </form>

          <div className="relative my-5">
            <Separator className="bg-[#e5e5e5]" />
            <span className="absolute left-1/2 -translate-x-1/2 -top-2.5 bg-white px-2 text-xs text-[#999]">or</span>
          </div>

          {/* Demo button — no AI/gemini logo, just clean text */}
          <Button variant="outline" className="w-full h-11 border-[#e5e5e5] hover:bg-[#f5f5f5] text-[#111]" onClick={tryDemo} disabled={loading}>
            Try the demo workspace
          </Button>

          <p className="text-sm text-center mt-6 text-[#666]">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button type="button" className="text-[#111] font-medium hover:underline" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </button>
          </p>
          <p className="text-[11px] text-center mt-3 text-[#999]">
            Demo: <code className="text-[#666]">demo@agentslin.app</code> / <code className="text-[#666]">demo1234</code>
          </p>
        </div>
      </div>

      {/* Right panel — stippled halftone graphic */}
      <div className="hidden lg:flex w-[45%] items-center justify-center relative overflow-hidden bg-white">
        {/* Stippled dot pattern — dense to sparse gradient */}
        <div className="absolute inset-0" style={{
          backgroundImage: 'radial-gradient(circle, #111 1px, transparent 1px)',
          backgroundSize: '12px 12px',
          maskImage: 'linear-gradient(135deg, transparent 10%, black 50%, black 100%)',
          WebkitMaskImage: 'linear-gradient(135deg, transparent 10%, black 50%, black 100%)',
          opacity: 0.7,
        }} />
        {/* Solid black organic shape on bottom-right */}
        <div className="absolute bottom-0 right-0 w-[60%] h-[60%] bg-[#111] rounded-tl-[100%]" style={{ opacity: 0.95 }} />
        
        {/* Content overlay */}
        <div className="relative z-10 max-w-sm px-8 text-[#111]">
          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#111] text-white px-3 py-1 text-xs font-medium mb-4">
              <Check className="size-3" /> AI-powered support
            </div>
            <h2 className="text-3xl font-bold tracking-tight mb-3" style={{ fontFamily: 'var(--font-inter), sans-serif', letterSpacing: '-0.02em' }}>
              Build an AI that<br />understands your<br />business.
            </h2>
            <p className="text-sm text-[#666] leading-relaxed">
              Tell us what you need, connect your business information, and deploy a context-aware support agent to your website.
            </p>
          </div>

          <div className="space-y-2.5">
            {[
              { icon: ShieldCheck, text: 'Never invents. Escalates when uncertain.' },
              { icon: Zap, text: 'Deploy in minutes, not weeks.' },
              { icon: MessageSquareText, text: 'Structured context — not a generic chatbot.' },
            ].map((f, i) => (
              <div key={i} className="flex items-center gap-2.5">
                <div className="size-7 rounded-lg bg-[#111] flex items-center justify-center shrink-0">
                  <f.icon className="size-3.5 text-white" />
                </div>
                <span className="text-sm text-[#333]">{f.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
