'use client'

import { useState } from 'react'
import { useApp } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { toast } from 'sonner'
import { ArrowRight, Loader2 } from 'lucide-react'

/* Compact sign-in card — mirrors the AuthScreen form (fields, styling,
 * copy) but sized for embedding in the landing page. Calls login /
 * signup / demo straight from the app store. */

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[11px] font-medium uppercase tracking-wide text-[#666]">
        {label}
      </Label>
      {children}
    </div>
  )
}

export function SignInCard() {
  const { login, signup, demo, loading } = useApp()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [businessName, setBusinessName] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      if (mode === 'login') await login(email, password)
      else await signup({ email, password, name, businessName })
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

  const inputCls = 'h-11 border-[#e5e5e5] focus:border-[#111]'

  return (
    <div
      className="w-full max-w-md rounded-2xl border border-[#e5e5e5] bg-white p-6 shadow-2xl shadow-black/[0.04] sm:p-8"
      style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.04), 0 8px 24px rgba(0,0,0,0.05)' }}
    >
      <div className="mb-6">
        <h3 className="text-xl font-semibold tracking-tight text-[#111]">
          {mode === 'login' ? 'Sign in' : 'Create your account'}
        </h3>
        <p className="mt-1 text-sm text-[#666]">
          {mode === 'login'
            ? 'Welcome back — your agents are waiting.'
            : 'Build your first AI support agent in minutes.'}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        {mode === 'signup' && (
          <>
            <Field id="su-name" label="Your name">
              <Input
                id="su-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Jane Doe"
                className={inputCls}
              />
            </Field>
            <Field id="su-business" label="Business name (optional)">
              <Input
                id="su-business"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Samsung Bangladesh"
                className={inputCls}
              />
            </Field>
          </>
        )}
        <Field id="signin-email" label="Email">
          <Input
            id="signin-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="you@business.com"
            className={inputCls}
            autoComplete="email"
          />
        </Field>
        <Field id="signin-password" label="Password">
          <Input
            id="signin-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="Min. 6 characters"
            className={inputCls}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </Field>
        <Button
          type="submit"
          disabled={loading}
          className="h-11 w-full border-0 bg-[#111] text-white press-feedback hover:bg-[#333]"
        >
          {loading ? <Loader2 className="size-4 animate-spin" /> : null}
          {mode === 'login' ? 'Sign in' : 'Create account'}
          {!loading && <ArrowRight className="size-4" />}
        </Button>
      </form>

      <div className="relative my-5">
        <Separator className="bg-[#e5e5e5]" />
        <span className="absolute left-1/2 -top-2.5 -translate-x-1/2 bg-white px-2 text-xs text-[#999]">or</span>
      </div>

      <Button
        variant="outline"
        className="h-11 w-full border-[#e5e5e5] text-[#111] hover:bg-[#f5f5f5]"
        onClick={tryDemo}
        disabled={loading}
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : null} Try the demo workspace
      </Button>

      <p className="mt-5 text-center text-sm text-[#666]">
        {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
        <button
          type="button"
          className="font-medium text-[#111] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}
        >
          {mode === 'login' ? 'Sign up' : 'Sign in'}
        </button>
      </p>
    </div>
  )
}
