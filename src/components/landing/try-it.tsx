'use client'

import { useEffect, useState } from 'react'
import { BadgeCheck, Sparkles } from 'lucide-react'
import { SupportWidget } from '@/components/widget/support-widget'
import { SectionHeading } from './shared'
import { MockChatWindow } from './mock-chat'

/* ------------------------------------------------------------------ *
 * "Try it right now" — embeds the REAL published demo widget (via
 * /api/demo/widget-key) inside a browser mock. Falls back to the
 * looping mock conversation if the demo is unavailable.
 * ------------------------------------------------------------------ */

interface DemoWidgetConfig {
  available: boolean
  publicKey?: string
  widgetName?: string
  welcomeMessage?: string
  accentColor?: string
  position?: string
  language?: string
}

const SUGGESTIONS = [
  'Is the Galaxy S24 Ultra in stock?',
  'How long does delivery take?',
  'What is the refund policy?',
]

function LiveDemo({
  publicKey,
  widgetName,
  welcomeMessage,
  accentColor,
  position,
  language,
}: {
  publicKey: string
  widgetName?: string
  welcomeMessage?: string
  accentColor?: string
  position?: string
  language?: string
}) {
  return (
    <div className="relative h-[560px] overflow-hidden border-y border-[#e8e8e8] bg-[#f7f7f8] sm:rounded-2xl sm:border sm:shadow-2xl sm:shadow-black/[0.06]">
      {/* Decorative store page behind the widget */}
      <div aria-hidden="true" className="absolute inset-0">
        <div className="flex items-center justify-between border-b border-[#ececec] bg-white px-5 py-3">
          <div className="text-xs font-bold tracking-[0.08em] text-[#111]">SAMSUNG BD</div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground/70">
            <span>Galaxy</span>
            <span>TVs</span>
            <span className="hidden sm:inline">Audio</span>
          </div>
        </div>
        <div className="px-6 pt-10 text-center">
          <div className="mx-auto h-3 w-44 rounded bg-[#e8e8e8]" />
          <div className="mx-auto mt-2.5 h-3 w-28 rounded bg-[#efefef]" />
          <div className="mt-8 grid grid-cols-3 gap-3 px-2 sm:px-10">
            {['#e8f1f8', '#f7f2ee', '#eef2f4'].map((c) => (
              <div key={c} className="space-y-1.5">
                <div className="h-20 rounded-lg" style={{ background: c }} />
                <div className="mx-auto h-2 w-10 rounded bg-[#e8e8e8]" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* The real widget — SupportWidget in preview mode renders
          absolutely positioned (bottom-right) inside this relative frame. */}
      <SupportWidget
        preview
        publicKey={publicKey}
        widgetName={widgetName || 'Support'}
        welcomeMessage={welcomeMessage || 'Hi! How can I help you today?'}
        accentColor={accentColor || '#3b82f6'}
        position={position || 'bottom-right'}
        language={language || 'en'}
      />
    </div>
  )
}

export function TryItSection() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading')
  const [cfg, setCfg] = useState<DemoWidgetConfig | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/demo/widget-key')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Request failed'))))
      .then((d: DemoWidgetConfig) => {
        if (cancelled) return
        if (d && d.available && d.publicKey) {
          setCfg(d)
          setStatus('ready')
        } else {
          setStatus('fallback')
        }
      })
      .catch(() => {
        if (!cancelled) setStatus('fallback')
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section id="try-it" className="scroll-mt-24 border-y border-[#e8e8e8] bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-0 sm:px-6">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
          <div className="px-4 sm:px-0">
            <SectionHeading
              eyebrow="Try it right now"
              title="This is a real AI agent."
              sub="Not a recording — the same live widget your customers would see, answering from real business context. Ask it about phones, delivery, or refunds."
            />
            <div className="mt-6 rounded-xl border border-[#e8e8e8] bg-[#f5f5f5] p-4">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Sparkles className="size-3.5 text-primary" /> Try asking:
              </div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((q) => (
                  <span
                    key={q}
                    className="rounded-full border border-[#e0e0e0] bg-white px-3 py-1.5 text-xs text-muted-foreground shadow-sm"
                  >
                    &ldquo;{q}&rdquo;
                  </span>
                ))}
              </div>
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
              <BadgeCheck className="size-3.5 shrink-0 text-success" />
              Answers are grounded in the demo store&rsquo;s real catalog and policies.
            </p>
          </div>

          <div>
            {status === 'ready' && cfg?.publicKey && (
              <LiveDemo
                publicKey={cfg.publicKey}
                widgetName={cfg.widgetName}
                welcomeMessage={cfg.welcomeMessage}
                accentColor={cfg.accentColor}
                position={cfg.position}
                language={cfg.language}
              />
            )}
            {status === 'fallback' && (
              <div className="px-4 sm:px-0">
                <MockChatWindow />
              </div>
            )}
            {status === 'loading' && (
              <div className="shimmer mx-4 h-[560px] rounded-2xl sm:mx-0" aria-hidden="true" />
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
