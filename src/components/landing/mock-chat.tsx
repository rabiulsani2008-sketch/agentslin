'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Lock, Mic, Search, Send, ShoppingBag } from 'lucide-react'
import { cn } from '@/lib/utils'
import { prefersReducedMotion } from './shared'

/* ------------------------------------------------------------------ *
 * A scripted, endlessly looping support conversation — the "visual"
 * centerpiece of the hero (and the fallback for the live demo section).
 * Only transform/opacity animations; cheap and smooth.
 * ------------------------------------------------------------------ */

interface ScriptMessage {
  role: 'customer' | 'ai'
  text: string
  escalated?: boolean
}

interface LiveMessage {
  msg: ScriptMessage
  chars: number
}

export const DEMO_SCRIPT: ScriptMessage[] = [
  { role: 'customer', text: 'Hi! Do you have the Galaxy Buds3 Pro in stock?' },
  { role: 'ai', text: 'Hey! Yes — Galaxy Buds3 Pro is in stock at BDT 18,999 with a 6-month warranty. Want one reserved for you?' },
  { role: 'customer', text: 'Nice. How long does delivery to Chattogram take?' },
  { role: 'ai', text: '2–3 days by courier — and delivery is free, since it\u2019s over BDT 50,000 with your other items.' },
  { role: 'customer', text: 'Perfect. I also need a refund for my order #1042.' },
  { role: 'ai', text: 'Got it — I\u2019ve passed your refund request to our team and they\u2019ll reply within a few hours.', escalated: true },
]

/* Loop timing (ms) */
const RESTART_MS = 700
const AFTER_CUSTOMER_MS = 950
const THINKING_MS = 1050
const CHAR_MS = 22
const AFTER_AI_MS = 1150
const HOLD_MS = 4000

export function useMockConversation(script: ScriptMessage[]) {
  // Reduced motion: show the finished conversation statically.
  const [messages, setMessages] = useState<LiveMessage[]>(() =>
    prefersReducedMotion() ? script.map((msg) => ({ msg, chars: msg.text.length })) : []
  )
  const [thinking, setThinking] = useState(false)

  useEffect(() => {
    if (prefersReducedMotion()) return

    let cancelled = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        timers.push(setTimeout(resolve, ms))
      })

    const run = async () => {
      while (!cancelled) {
        setMessages([])
        setThinking(false)
        await wait(RESTART_MS)
        for (const msg of script) {
          if (cancelled) return
          if (msg.role === 'customer') {
            setMessages((prev) => [...prev, { msg, chars: msg.text.length }])
            await wait(AFTER_CUSTOMER_MS)
          } else {
            setThinking(true)
            await wait(THINKING_MS)
            if (cancelled) return
            setThinking(false)
            setMessages((prev) => [...prev, { msg, chars: 0 }])
            for (let i = 1; i <= msg.text.length; i++) {
              if (cancelled) return
              setMessages((prev) => {
                const copy = [...prev]
                copy[copy.length - 1] = { msg, chars: i }
                return copy
              })
              await wait(CHAR_MS)
            }
            await wait(AFTER_AI_MS)
          }
        }
        // Hold the finished conversation (incl. escalation note) a beat.
        await wait(HOLD_MS)
      }
    }
    run()

    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [script])

  const finished =
    messages.length === script.length &&
    messages[messages.length - 1].chars >= script[script.length - 1].text.length

  return { messages, thinking, finished }
}

function ThinkingBubble() {
  return (
    <div className="flex animate-fade-in-up justify-start">
      <div className="flex gap-1 rounded-2xl rounded-bl-md border border-gray-200 bg-white px-3.5 py-2.5 shadow-sm">
        <span className="typing-dot size-1.5 rounded-full bg-gray-400" />
        <span className="typing-dot size-1.5 rounded-full bg-gray-400" style={{ animationDelay: '0.15s' }} />
        <span className="typing-dot size-1.5 rounded-full bg-gray-400" style={{ animationDelay: '0.3s' }} />
      </div>
    </div>
  )
}

/** The scrolling conversation + fake input bar (the inside of the widget). */
export function MockConversation({
  script = DEMO_SCRIPT,
  className,
}: {
  script?: ScriptMessage[]
  className?: string
}) {
  const reduced = prefersReducedMotion()
  const { messages, thinking } = useMockConversation(script)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, thinking])

  return (
    <div className={cn('flex h-[300px] flex-col bg-[#fafafa]', className)}>
      {/* Messages */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {messages.map((m, i) => {
          const text = m.msg.text.slice(0, m.chars)
          const complete = m.chars >= m.msg.text.length
          return (
            <div
              key={i}
              className={cn(
                'flex',
                !reduced && 'animate-fade-in-up',
                m.msg.role === 'customer' ? 'justify-end' : 'justify-start',
              )}
            >
              <div
                className={cn(
                  'max-w-[82%] rounded-2xl px-3.5 py-2 text-[12.5px] leading-relaxed',
                  m.msg.role === 'customer'
                    ? 'rounded-br-md bg-[#0284c7] text-white'
                    : 'rounded-bl-md border border-gray-200 bg-white text-gray-900 shadow-sm',
                )}
              >
                {text}
                {m.msg.escalated && complete && (
                  <div
                    className={cn(
                      'mt-1.5 flex items-center gap-1 text-[10.5px] font-medium text-gray-500',
                      !reduced && 'animate-fade-in-up',
                    )}
                  >
                    <ArrowUpRight className="size-3" /> Escalated to human support
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {thinking && <ThinkingBubble />}
      </div>

      {/* Fake input row (decorative) */}
      <div className="border-t border-gray-100 bg-white p-3">
        <div className="flex items-center gap-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl text-gray-400">
            <Mic className="size-4" />
          </div>
          <div className="flex h-9 flex-1 items-center rounded-xl border border-gray-200 bg-[#fafafa] px-3 text-[12px] text-gray-400">
            Type a message…
          </div>
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#0284c7] text-white shadow-sm">
            <Send className="size-3.5" />
          </div>
        </div>
        <div className="mt-1.5 text-center text-[9px] text-gray-400">Powered by AgentsLIN</div>
      </div>
    </div>
  )
}

/** Browser-frame mock: chrome + url bar + a sliver of the host website +
 *  the widget header + the looping conversation. Purely decorative. */
export function MockChatWindow({
  className,
  url = 'yourbusiness.com',
}: {
  className?: string
  url?: string
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white text-left shadow-2xl shadow-black/[0.06]',
        className,
      )}
    >
      {/* Browser chrome */}
      <div className="flex items-center gap-3 border-b border-[#ececec] bg-[#f7f7f8] px-3.5 py-2.5">
        <div className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-[#ff5f57]/90" />
          <span className="size-2.5 rounded-full bg-[#febc2e]/90" />
          <span className="size-2.5 rounded-full bg-[#28c840]/90" />
        </div>
        <div className="flex h-7 flex-1 items-center gap-1.5 rounded-md border border-[#e8e8e8] bg-white px-2.5 text-[11px] text-muted-foreground">
          <Lock className="size-3 shrink-0" />
          <span className="truncate">{url}</span>
        </div>
      </div>

      {/* Sliver of the host website */}
      <div className="flex items-center justify-between border-b border-[#f0f0f0] px-4 py-2.5">
        <div className="text-[10px] font-bold tracking-[0.08em] text-[#111]">SAMSUNG BD</div>
        <div className="flex items-center gap-3 text-muted-foreground">
          <Search className="size-3.5" />
          <ShoppingBag className="size-3.5" />
        </div>
      </div>

      {/* Widget header (mirrors the real widget) */}
      <div className="flex items-center gap-2.5 bg-[#0284c7] px-4 py-2.5 text-white">
        <img src="/logo.png" alt="" className="size-8 rounded-lg border border-white/20 bg-white/15 object-cover" />
        <div className="min-w-0">
          <div className="text-[13px] font-semibold leading-tight">Samsung Support</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] opacity-85">
            <span className="size-1.5 rounded-full bg-green-300" />
            Online · AI-powered
          </div>
        </div>
      </div>

      <MockConversation />
    </div>
  )
}
