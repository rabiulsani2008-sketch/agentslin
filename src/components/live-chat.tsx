'use client'

import { useRef, useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import { useWorkspaceId } from '@/lib/store'
import { api } from '@/lib/api-client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Loader2, Send, Bot, User, Database, Link2, Sparkles, RotateCcw, ChevronDown, ChevronRight, Mic, Square, Volume2, VolumeX } from 'lucide-react'
import { VoiceWaveform } from '@/components/voice-waveform'
import { VoicePlaybackControls } from '@/components/voice-playback-controls'
import { BrowserSpeechPlayer, stopBrowserSpeak } from '@/lib/browser-speech'
import { createVoiceRecorder, type VoiceRecorder } from '@/lib/voice-recorder'
import { cn } from '@/lib/utils'

interface ChatMsg {
  role: 'customer' | 'ai'
  content: string
  streaming?: boolean
  decision?: string
  context?: any
  sources?: any
  escalated?: boolean
}

interface LiveChatProps {
  agentId: string | null
}

type VoiceUiState = 'idle' | 'listening' | 'transcribing' | 'speaking'

export function LiveChat({ agentId }: LiveChatProps) {
  const wsId = useWorkspaceId()
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [convId, setConvId] = useState<string | null>(null)
  const [voiceState, setVoiceState] = useState<VoiceUiState>('idle')
  const [speakerOn, setSpeakerOn] = useState(false)
  // Playback state (pause / ±10s / seek — shared by <audio> and browser voice)
  const [speechPaused, setSpeechPaused] = useState(false)
  const [speechTime, setSpeechTime] = useState({ cur: 0, dur: 0 })
  const [speechMode, setSpeechMode] = useState<'server' | 'browser' | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const recorderRef = useRef<VoiceRecorder | null>(null)
  if (recorderRef.current == null) recorderRef.current = createVoiceRecorder()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const browserPlayerRef = useRef<BrowserSpeechPlayer | null>(null)
  const speechTickRef = useRef<number | null>(null)
  const speakerOnRef = useRef(false)

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }) }, [messages])

  const stopSpeechTicker = useCallback(() => {
    if (speechTickRef.current != null) {
      window.clearInterval(speechTickRef.current)
      speechTickRef.current = null
    }
  }, [])

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      try { audioRef.current.pause() } catch { /* already paused */ }
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current = null
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
    if (browserPlayerRef.current) {
      browserPlayerRef.current.stop()
      browserPlayerRef.current = null
    }
    stopBrowserSpeak()
    stopSpeechTicker()
    setSpeechPaused(false)
    setSpeechTime({ cur: 0, dur: 0 })
    setSpeechMode(null)
  }, [stopSpeechTicker])

  const speakReply = useCallback(async (text: string) => {
    stopAudio()
    setVoiceState((v) => (v === 'idle' ? 'speaking' : v))
    if (!text.trim()) { setVoiceState((v) => (v === 'speaking' ? 'idle' : v)); return }
    // Browser-voice player (Bangla fallback) with pause / ±10s controls.
    const playInBrowser = () => {
      const player = new BrowserSpeechPlayer(text, {
        lang: 'bn',
        rate: 1,
        onEnd: () => {
          setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
          stopAudio()
        },
      })
      browserPlayerRef.current = player
      setSpeechMode('browser')
      setSpeechPaused(false)
      setSpeechTime({ cur: 0, dur: player.duration })
      player.start()
      stopSpeechTicker()
      speechTickRef.current = window.setInterval(() => {
        const p = browserPlayerRef.current
        if (!p) return stopSpeechTicker()
        setSpeechTime({ cur: p.getTime(), dur: p.duration })
      }, 250)
    }
    try {
      // The server sanitises money/symbols/markdown before synthesis.
      const url = await api.voice.speak(text, 1.0)
      if (!speakerOnRef.current || recorderRef.current?.isRecording()) { URL.revokeObjectURL(url); return }
      stopAudio()
      setVoiceState((v) => (v === 'idle' ? 'speaking' : v))
      audioUrlRef.current = url
      const audio = new Audio(url)
      audioRef.current = audio
      const finish = () => {
        setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
        stopAudio()
      }
      audio.onended = finish
      audio.onerror = finish
      audio.ontimeupdate = () => setSpeechTime({ cur: audio.currentTime, dur: audio.duration || 0 })
      audio.ondurationchange = () => setSpeechTime((s) => ({ cur: Math.min(audio.currentTime, s.cur + 0.25), dur: audio.duration || 0 }))
      audio.onplay = () => setSpeechPaused(false)
      audio.onpause = () => setSpeechPaused(true)
      setSpeechMode('server')
      setSpeechTime({ cur: 0, dur: audio.duration || 0 })
      await audio.play()
    } catch (e: any) {
      // Bangla-heavy text: the server engine refuses it — use the browser's voice.
      if (e?.status === 422 || e?.message === 'voice-unsupported-language' || e?.code === 'BANGLA') {
        if (speakerOnRef.current && !recorderRef.current?.isRecording()) playInBrowser()
        else setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
        return
      }
      stopAudio()
      setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
    }
  }, [stopAudio, stopSpeechTicker])

  /* Playback controls: pause/resume, ±10 seconds, click-to-seek. */
  const toggleSpeechPause = useCallback(() => {
    if (speechMode === 'server' && audioRef.current) {
      const a = audioRef.current
      if (a.paused) void a.play().catch(() => {})
      else a.pause()
      setSpeechPaused(!a.paused)
    } else if (speechMode === 'browser' && browserPlayerRef.current) {
      const p = browserPlayerRef.current
      if (p.paused) { p.resume(); setSpeechPaused(false) }
      else { p.pause(); setSpeechPaused(true) }
    }
  }, [speechMode])

  const skipSpeech = useCallback((delta: number) => {
    if (speechMode === 'server' && audioRef.current) {
      const a = audioRef.current
      if (Number.isFinite(a.duration) && a.duration > 0) {
        a.currentTime = Math.min(Math.max(0, a.currentTime + delta), Math.max(0, a.duration - 0.05))
        setSpeechTime({ cur: a.currentTime, dur: a.duration })
      }
    } else if (speechMode === 'browser' && browserPlayerRef.current) {
      browserPlayerRef.current.skip(delta)
      setSpeechPaused(false)
    }
  }, [speechMode])

  const seekSpeech = useCallback((ratio: number) => {
    if (speechMode === 'server' && audioRef.current) {
      const a = audioRef.current
      if (Number.isFinite(a.duration) && a.duration > 0) {
        a.currentTime = ratio * a.duration
        setSpeechTime({ cur: a.currentTime, dur: a.duration })
      }
    } else if (speechMode === 'browser' && browserPlayerRef.current) {
      browserPlayerRef.current.seekTo(ratio)
      setSpeechPaused(false)
    }
  }, [speechMode])

  // Release mic + audio on unmount (also covers view changes)
  useEffect(() => {
    return () => {
      recorderRef.current?.cancel()
      stopAudio()
    }
  }, [stopAudio])

  const send = async (override?: string) => {
    const text = (override ?? input).trim()
    if (!text || sending || !wsId || !agentId) return
    setInput('')
    setSending(true)
    stopAudio()
    setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
    setMessages((m) => [...m, { role: 'customer', content: text }, { role: 'ai', content: '', streaming: true }])
    try {
      const res = await fetch(`/api/conversations?workspaceId=${wsId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: convId || '__new__', message: text, stream: true }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || `HTTP ${res.status}`)
      }
      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let buf = '', full = '', meta: any = null
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop() || ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const ev = JSON.parse(line.slice(6))
            if (ev.type === 'chunk') { full += ev.content; setMessages((m) => { const c = [...m]; c[c.length - 1] = { role: 'ai', content: full, streaming: true }; return c }) }
            else if (ev.type === 'done') { meta = ev.meta }
            else if (ev.type === 'end') { if (ev.conversationId) setConvId(ev.conversationId) }
            else if (ev.type === 'error') { throw new Error(ev.message) }
          } catch {}
        }
      }
      setMessages((m) => { const c = [...m]; c[c.length - 1] = { role: 'ai', content: full || '(no response)', streaming: false, decision: meta?.decision, context: meta?.context, sources: meta?.sourcesUsed, escalated: meta?.decision === 'escalate' }; return c })
      if (speakerOnRef.current && full.trim()) void speakReply(full)
    } catch (e: any) {
      setMessages((m) => { const c = [...m]; c[c.length - 1] = { role: 'ai', content: `Error: ${e.message}`, streaming: false }; return c })
    } finally {
      setSending(false)
    }
  }

  const toggleSpeaker = () => {
    const next = !speakerOn
    setSpeakerOn(next)
    speakerOnRef.current = next
    if (!next) {
      stopAudio()
      setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
    }
  }

  const toggleMic = async () => {
    if (sending || voiceState === 'transcribing') return
    const recorder = recorderRef.current
    if (!recorder) return
    if (voiceState === 'listening') {
      // Tap again: stop → transcribe → drop text into input → auto-send (hands-free)
      setVoiceState('transcribing')
      try {
        const { base64, durationMs } = await recorder.stop()
        if (durationMs < 400 || !base64) { setVoiceState('idle'); return }
        const text = (await api.voice.transcribe(base64) || '').trim()
        if (!text) { setVoiceState('idle'); return }
        const combined = (input.trim() ? input.trim() + ' ' : '') + text
        setInput(combined)
        setVoiceState('idle')
        void send(combined)
      } catch (e: any) {
        recorder.cancel()
        setVoiceState('idle')
        toast.error(e?.message || 'Voice transcription failed')
      }
    } else {
      // idle / speaking → start a fresh recording
      try {
        stopAudio()
        setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
        await recorder.start()
        setVoiceState('listening')
      } catch (e: any) {
        toast.error(e?.message || 'Could not start voice input')
      }
    }
  }

  const reset = () => {
    setMessages([])
    setConvId(null)
    setInput('')
    stopAudio()
    recorderRef.current?.cancel()
    setVoiceState('idle')
  }

  if (!agentId) {
    return <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Generate an agent first to use live chat testing.</CardContent></Card>
  }

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      {/* Chat */}
      <Card className="lg:col-span-2 flex flex-col h-[600px]">
        <div className="h-12 border-b flex items-center justify-between px-4 shrink-0">
          <div className="flex items-center gap-2"><Bot className="size-4 text-primary" /><span className="text-sm font-medium">Live test chat</span><Badge variant="secondary" className="text-[10px]">Streaming</Badge></div>
          <Button size="sm" variant="ghost" onClick={reset}><RotateCcw className="size-3.5 mr-1" /> Reset</Button>
        </div>
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 scroll-thin bg-muted/20">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground">
              <div className="orb-wrap mb-3" data-state="idle" style={{ width: 48, height: 48 }}><span className="orb-ring" /><span className="orb-core block w-full h-full" /></div>
              <p className="text-sm font-medium">Test your agent live</p>
              <p className="text-xs mt-1 max-w-xs">Send any customer message and see how your agent responds — with streaming, context inspection, and decision tracking.</p>
            </div>
          )}
          {messages.map((m, i) => <ChatBubble key={i} m={m} />)}
        </div>
        <div className="border-t p-3 shrink-0">
          {voiceState !== 'idle' && (
            <div className="mb-2 flex min-h-[44px] items-center gap-2.5 rounded-lg border bg-muted/40 px-3 py-1.5">
              {voiceState === 'transcribing' ? (
                <>
                  <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
                  <span className="shrink-0 text-xs font-medium text-primary">Transcribing…</span>
                  <VoiceWaveform state="transcribing" height={20} className="min-w-0 flex-1" />
                </>
              ) : voiceState === 'listening' ? (
                <>
                  <span className="size-2 shrink-0 animate-pulse rounded-full bg-red-500" />
                  <span className="shrink-0 text-xs font-medium text-red-500">Listening…</span>
                  <VoiceWaveform state="listening" height={20} className="min-w-0 flex-1" getLevel={() => recorderRef.current?.getLevel() ?? 0} />
                </>
              ) : (
                <div className="min-w-0 flex-1">
                  <VoicePlaybackControls
                    waveform={<VoiceWaveform state={speechPaused ? 'idle' : 'speaking'} height={20} className="min-w-0 w-full" />}
                    paused={speechPaused}
                    currentTime={speechTime.cur}
                    duration={speechTime.dur}
                    onToggle={toggleSpeechPause}
                    onSkip={skipSpeech}
                    onSeek={seekSpeech}
                    onStop={() => { stopAudio(); setVoiceState((v) => (v === 'speaking' ? 'idle' : v)) }}
                    playingLabel="Speaking…"
                    pausedLabel="Paused"
                  />
                </div>
              )}
            </div>
          )}
          <div className="flex items-end gap-2">
            <Textarea value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} placeholder={voiceState === 'listening' ? 'Listening… tap the mic to send' : 'Type a customer message…'} className="min-h-[40px] max-h-24 resize-none text-sm" rows={1} disabled={sending} />
            <Button onClick={toggleMic} disabled={sending || voiceState === 'transcribing'} size="icon" variant="ghost" aria-label={voiceState === 'listening' ? 'Stop recording and send' : 'Record a voice message'} className={cn('h-10 w-10 shrink-0', voiceState === 'listening' ? 'text-red-500 hover:text-red-600' : 'text-muted-foreground')}>
              {voiceState === 'listening' ? <Square className="size-4" /> : <Mic className="size-4" />}
            </Button>
            <Button onClick={toggleSpeaker} size="icon" variant="ghost" aria-label={speakerOn ? 'Turn off spoken replies' : 'Turn on spoken replies'} aria-pressed={speakerOn} className={cn('h-10 w-10 shrink-0', speakerOn ? 'text-primary' : 'text-muted-foreground')}>
              {speakerOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </Button>
            <Button onClick={() => send()} disabled={sending || !input.trim()} size="icon" className="h-10 w-10 shrink-0">{sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}</Button>
          </div>
        </div>
      </Card>

      {/* Last response inspection */}
      <Card className="flex flex-col h-[600px]">
        <div className="h-12 border-b flex items-center px-4 gap-2 shrink-0"><Database className="size-4 text-primary" /><span className="text-sm font-medium">Last response inspection</span></div>
        <div className="flex-1 overflow-y-auto p-3 space-y-3 scroll-thin">
          {(() => {
            const last = messages[messages.length - 1]
            if (!last || last.role !== 'ai' || last.streaming) {
              return <div className="text-xs text-muted-foreground/70 italic text-center py-8">Send a message to inspect the agent&apos;s context, sources and decision.</div>
            }
            return <InspectionView m={last} />
          })()}
        </div>
      </Card>
    </div>
  )
}

function ChatBubble({ m }: { m: ChatMsg }) {
  const [showCtx, setShowCtx] = useState(false)
  return (
    <div className={cn('flex animate-fade-in-up', m.role === 'customer' ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed', m.role === 'customer' ? 'bg-primary text-primary-foreground rounded-br-sm' : 'bg-card border rounded-bl-sm')}>
        <div className="flex items-center gap-1.5 mb-0.5 text-[10px] opacity-80">
          {m.role === 'customer' ? <><User className="size-2.5" /> You (customer)</> : <><Bot className="size-2.5" /> Agent</>}
        </div>
        <div className="whitespace-pre-wrap">
          {m.content || (m.streaming && <span className="flex gap-1 py-1"><span className="typing-dot size-1.5 rounded-full bg-muted-foreground" /><span className="typing-dot size-1.5 rounded-full bg-muted-foreground" style={{ animationDelay: '0.15s' }} /><span className="typing-dot size-1.5 rounded-full bg-muted-foreground" style={{ animationDelay: '0.3s' }} /></span>)}
        </div>
        {m.role === 'ai' && !m.streaming && (m.context || m.sources || m.decision) && (
          <div className="mt-1.5 pt-1.5 border-t border-border/50">
            <button onClick={() => setShowCtx((s) => !s)} className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1">
              {showCtx ? <ChevronDown className="size-2.5" /> : <ChevronRight className="size-2.5" />} Why this answer?
            </button>
            {showCtx && <InspectionView m={m} compact />}
          </div>
        )}
      </div>
    </div>
  )
}

function InspectionView({ m, compact }: { m: ChatMsg; compact?: boolean }) {
  const ctx = typeof m.context === 'string' ? safe(m.context) : m.context
  const sources = typeof m.sources === 'string' ? safe(m.sources) : m.sources
  return (
    <div className={cn('space-y-2.5', !compact && 'text-sm')}>
      {m.decision && (
        <div className="rounded-lg bg-muted/50 p-2.5">
          <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1">Decision</div>
          <Badge variant="outline" className="capitalize text-[10px]">{m.decision}</Badge>
          {m.escalated && <div className="text-[10px] text-warning mt-1 flex items-center gap-1"><Sparkles className="size-2.5" /> Escalated to human</div>}
        </div>
      )}
      {ctx && (ctx.products?.length || ctx.policies?.length || ctx.rules?.length) && (
        <div className="rounded-lg border p-2.5">
          <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1.5 flex items-center gap-1"><Database className="size-3" /> Context used</div>
          <ul className="space-y-0.5 text-xs">
            {ctx.products?.map((p: string, i: number) => <li key={`p${i}`}>• <span className="text-muted-foreground">Product:</span> {p}</li>)}
            {ctx.policies?.map((p: string, i: number) => <li key={`po${i}`}>• <span className="text-muted-foreground">Policy:</span> {p}</li>)}
            {ctx.rules?.map((r: string, i: number) => <li key={`r${i}`}>• <span className="text-muted-foreground">Rule:</span> {r}</li>)}
          </ul>
        </div>
      )}
      {sources?.length > 0 && (
        <div className="rounded-lg border p-2.5">
          <div className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide mb-1.5 flex items-center gap-1"><Link2 className="size-3" /> Sources</div>
          <ul className="space-y-0.5 text-xs">
            {sources.map((s: any, i: number) => <li key={i}>• {s.name} <span className="text-muted-foreground">({s.type}, priority {s.priority})</span></li>)}
          </ul>
        </div>
      )}
      {ctx?.conflicts?.length > 0 && (
        <div className="rounded-lg border border-warning/30 bg-warning/5 p-2.5">
          <div className="text-[10px] font-medium text-warning uppercase tracking-wide mb-1">Conflicts detected</div>
          <ul className="space-y-0.5 text-xs">{ctx.conflicts.map((c: string, i: number) => <li key={i}>⚠ {c}</li>)}</ul>
        </div>
      )}
    </div>
  )
}

function safe(s: string): any { try { return JSON.parse(s) } catch { return null } }
