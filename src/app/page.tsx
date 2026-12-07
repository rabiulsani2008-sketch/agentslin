'use client'

import { useEffect, useState, Component, type ReactNode } from 'react'
import { useApp } from '@/lib/store'
import { AppShell } from '@/components/app-shell'
import { LandingPage } from '@/components/landing/landing-page'
import { OnboardingScreen } from '@/components/views/onboarding'
import { Button } from '@/components/ui/button'

// Error boundary — catches any render crash so the user never sees a blank screen
class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; error?: Error }> {
  state = { hasError: false, error: undefined as Error | undefined }
  static getDerivedStateFromError(error: Error) { return { hasError: true, error } }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
          <div className="max-w-md text-center space-y-4">
            <div className="size-12 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-6"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </div>
            <h1 className="text-lg font-semibold">Something went wrong</h1>
            <p className="text-sm text-muted-foreground">{this.state.error?.message || 'An unexpected error occurred. Try reloading the page.'}</p>
            <Button onClick={() => window.location.reload()}>Reload application</Button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function LoadingScreen() {
  const [slow, setSlow] = useState(false)
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5000)
    const interval = setInterval(() => {
      setProgress((p) => Math.min(p + Math.random() * 15, 95))
    }, 200)
    return () => { clearTimeout(t); clearInterval(interval) }
  }, [])

  // "AgentsLIN" split into letters for the staggered wordmark reveal.
  const letters = 'AgentsLIN'.split('')
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#fafafa] flex items-center justify-center">
      {/* Fluid gradient blobs drifting behind everything */}
      <div aria-hidden="true" className="intro-blob intro-blob-a" />
      <div aria-hidden="true" className="intro-blob intro-blob-b" />
      <div aria-hidden="true" className="intro-blob intro-blob-c" />
      {/* Dot texture overlay */}
      <div className="absolute inset-0 dot-bg opacity-30" aria-hidden="true" />

      <div className="relative flex flex-col items-center gap-7 px-6">
        {/* Logo — spring pop, rotating glow, breathing, ripple rings */}
        <div className="intro-logo-shell">
          <span aria-hidden="true" className="intro-ripple" />
          <span aria-hidden="true" className="intro-ripple" style={{ animationDelay: '0.8s' }} />
          <span aria-hidden="true" className="intro-ripple" style={{ animationDelay: '1.6s' }} />
          <div aria-hidden="true" className="intro-logo-glow" />
          <img src="/logo.png" alt="AgentsLIN" className="intro-logo-img size-20 rounded-3xl object-cover" />
        </div>

        {/* Wordmark — letters rise one after another */}
        <div
          className="flex overflow-hidden text-[28px] font-bold tracking-tight sm:text-3xl"
          style={{ fontFamily: 'var(--font-inter), sans-serif', letterSpacing: '-0.03em' }}
          aria-label="AgentsLIN"
        >
          {letters.map((ch, i) => (
            <span
              key={i}
              className="intro-letter"
              style={{
                animationDelay: `${0.45 + i * 0.055}s`,
                color: i >= 7 ? 'var(--primary)' : undefined,
              }}
            >
              {ch}
            </span>
          ))}
        </div>

        {/* Progress bar with a sweeping highlight */}
        <div className="progress-bar-entrance relative h-1.5 w-56 overflow-hidden rounded-full bg-black/[0.07]">
          <div
            className="relative h-full rounded-full transition-all duration-300"
            style={{ width: `${progress}%`, background: 'linear-gradient(90deg, #0284c7, #67c6f5)' }}
          >
            <div aria-hidden="true" className="intro-progress-sweep" />
          </div>
        </div>

        {/* Status text */}
        <div className="status-entrance text-center">
          {slow ? (
            <p className="text-xs text-muted-foreground">Taking longer than usual. <button onClick={() => window.location.reload()} className="text-primary underline">Reload</button></p>
          ) : (
            <p className="text-xs text-gray-400">Preparing your workspace…</p>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  const { hydrated, user, view, hydrate, workspaces } = useApp()

  useEffect(() => {
    hydrate()
  }, [hydrate])

  if (!hydrated) return <LoadingScreen />
  if (!user)
    return (
      <ErrorBoundary>
        <LandingPage />
      </ErrorBoundary>
    )
  if (view === 'onboarding' || workspaces.length === 0) return <OnboardingScreen />

  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  )
}
