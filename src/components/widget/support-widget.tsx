'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { toast } from 'sonner'
import { Send, Loader2, ArrowDown, X, Sparkles, Mic, Square, Volume2, VolumeX, CheckCheck, Settings2, Gauge } from 'lucide-react'
import { api } from '@/lib/api-client'
import { VoiceWaveform } from '@/components/voice-waveform'
import { VoicePlaybackControls, fmtAudioTime } from '@/components/voice-playback-controls'
import { BrowserSpeechPlayer, stopBrowserSpeak } from '@/lib/browser-speech'
import { createVoiceRecorder, type VoiceRecorder } from '@/lib/voice-recorder'
import { cn } from '@/lib/utils'

interface WidgetMessage {
  role: 'customer' | 'ai'
  content: string
  streaming?: boolean
  decision?: string
  escalated?: boolean
  image?: string
  at?: string
}

function formatTime(): string {
  const d = new Date()
  let h = d.getHours()
  const m = d.getMinutes().toString().padStart(2, '0')
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h}:${m} ${ampm}`
}

/** Persisted per-widget voice preferences (best-effort localStorage). */
interface VoicePrefs { autoSpeak: boolean; rate: number }
const PREFS_KEY = 'agentslin_voice_prefs'
function loadPrefs(): VoicePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const p = JSON.parse(raw)
      if (typeof p.autoSpeak === 'boolean' && [0.75, 1, 1.25].includes(p.rate)) return p
    }
  } catch { /* ignore */ }
  return { autoSpeak: false, rate: 1 }
}

export function SupportWidget({
  publicKey,
  widgetName = 'Support',
  welcomeMessage = 'Hi! How can I help you today?',
  accentColor = '#0284c7',
  position = 'bottom-right',
  language = 'en',
  preview = false,
  logoUrl,
}: {
  publicKey: string
  widgetName?: string
  welcomeMessage?: string
  accentColor?: string
  position?: string
  language?: string
  preview?: boolean
  logoUrl?: string
}) {
  const [open, setOpen] = useState(preview)
  const [messages, setMessages] = useState<WidgetMessage[]>([{ role: 'ai', content: welcomeMessage, at: formatTime() }])
  const [input, setInput] = useState('')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [showScrollDown, setShowScrollDown] = useState(false)
  const [voiceState, setVoiceState] = useState<'idle' | 'listening' | 'transcribing' | 'speaking'>('idle')
  const [speakerOn, setSpeakerOn] = useState(false) // auto-speak toggle
  const [voiceRate, setVoiceRate] = useState<number>(1)
  const [playingIdx, setPlayingIdx] = useState<number | null>(null) // which message is being spoken
  const [loadingIdx, setLoadingIdx] = useState<number | null>(null) // which message is generating voice
  // Playback state (pause / ±10s / seek — shared by <audio> and browser voice)
  const [speechPaused, setSpeechPaused] = useState(false)
  const [speechTime, setSpeechTime] = useState({ cur: 0, dur: 0 })
  const [speechMode, setSpeechMode] = useState<'server' | 'browser' | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const recorderRef = useRef<VoiceRecorder | null>(null)
  if (recorderRef.current == null) recorderRef.current = createVoiceRecorder()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  // Browser-voice player for Bangla replies (the server engine would garble them)
  const browserPlayerRef = useRef<BrowserSpeechPlayer | null>(null)
  const speechTickRef = useRef<number | null>(null)
  // Per-message audio cache: the same reply is NEVER synthesized twice while
  // the widget is open (unless the voice speed changed).
  const audioCacheRef = useRef<Map<number, { url: string; rate: number }>>(new Map())
  const speakerOnRef = useRef(false)
  const rateRef = useRef(1)
  const lastFailedRef = useRef<string | null>(null)
  const settingsRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => { if (preview) setOpen(true) }, [preview])

  // Load persisted voice preferences once (client only)
  useEffect(() => {
    const p = loadPrefs()
    setSpeakerOn(p.autoSpeak)
    speakerOnRef.current = p.autoSpeak
    setVoiceRate(p.rate)
    rateRef.current = p.rate
  }, [])

  const savePrefs = useCallback((p: VoicePrefs) => {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)) } catch { /* ignore */ }
  }, [])

  // Close settings popover on outside click / Escape
  useEffect(() => {
    if (!settingsOpen) return
    const onDoc = (e: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) setSettingsOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSettingsOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [settingsOpen])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages])

  const stopSpeechTicker = useCallback(() => {
    if (speechTickRef.current != null) {
      window.clearInterval(speechTickRef.current)
      speechTickRef.current = null
    }
  }, [])

  const resetSpeechState = useCallback(() => {
    setSpeechPaused(false)
    setSpeechTime({ cur: 0, dur: 0 })
    setSpeechMode(null)
    stopSpeechTicker()
  }, [stopSpeechTicker])

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      try { audioRef.current.pause() } catch { /* already paused */ }
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current = null
    }
    if (audioUrlRef.current) {
      // Never revoke a URL owned by the cache — it is reused on re-listen.
      const isCached = Array.from(audioCacheRef.current.values()).some((v) => v.url === audioUrlRef.current)
      if (!isCached) URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
    if (browserPlayerRef.current) {
      browserPlayerRef.current.stop()
      browserPlayerRef.current = null
    }
    stopBrowserSpeak()
    resetSpeechState()
    setPlayingIdx(null)
  }, [resetSpeechState])

  // Release mic + audio on unmount — voice must never break the chat
  useEffect(() => {
    return () => {
      recorderRef.current?.cancel()
      stopAudio()
      audioCacheRef.current.forEach((v) => URL.revokeObjectURL(v.url))
      audioCacheRef.current.clear()
    }
  }, [stopAudio])

  const onScroll = () => {
    const el = scrollRef.current
    if (!el) return
    setShowScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 80)
  }

  const send = async (msgText?: string) => {
    const text = (msgText ?? input).trim()
    if (!text || sending) return
    setInput('')
    if (taRef.current) taRef.current.style.height = 'auto'
    setSending(true)
    setError(null)
    lastFailedRef.current = text
    stopAudio()
    setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
    setMessages((m) => [...m, { role: 'customer', content: text, at: formatTime() }, { role: 'ai', content: '', streaming: true }])
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 30000)

      const res = await fetch(`/api/widget/chat?pk=${publicKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, sessionId, stream: true }),
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      if (!res.ok) {
        if (res.status === 429) throw new Error('Too many messages. Please wait a moment.')
        if (res.status === 404) throw new Error('Support agent not found.')
        throw new Error(`Connection failed (${res.status})`)
      }
      if (!res.body) throw new Error('No response stream')

      const reader = res.body.getReader()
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
            if (ev.type === 'chunk') {
              full += ev.content
              setMessages((m) => { const c = [...m]; c[c.length - 1] = { role: 'ai', content: full, streaming: true }; return c })
            } else if (ev.type === 'done') { meta = ev.meta }
            else if (ev.type === 'end') { if (ev.sessionId) setSessionId(ev.sessionId) }
            else if (ev.type === 'error') { throw new Error(ev.message || 'Agent error') }
          } catch {}
        }
      }
      setMessages((m) => { const c = [...m]; c[c.length - 1] = { role: 'ai', content: full || 'Sorry, I could not generate a response.', streaming: false, decision: meta?.decision, escalated: meta?.decision === 'escalate', at: formatTime() }; return c })
      lastFailedRef.current = null
      if (speakerOnRef.current && full.trim()) void speakText(full, null)
    } catch (e: any) {
      setMessages((m) => { const c = [...m]; c.pop(); return c })
      if (e.name === 'AbortError') setError('Request timed out. Please try again.')
      else if (e.message?.includes('Failed to fetch')) setError('Cannot reach the support server.')
      else setError(e.message || 'Something went wrong.')
    } finally {
      setSending(false)
    }
  }

  // Real TTS playback of a reply — on demand (message listen button) or auto.
  // idx: which message bubble shows the "playing" indicator (null = auto-speak latest).
  // The server sanitises the text (money, symbols, markdown); Bangla-heavy
  // replies fall back to the browser's Bangla voice instead of garbling.
  const speakText = useCallback(async (text: string, idx: number | null) => {
    stopAudio()
    setLoadingIdx(idx)
    if (!text.trim()) { setLoadingIdx(null); return }
    // Browser-voice player (Bangla fallback) with pause / ±10s controls.
    const playInBrowser = () => {
      const player = new BrowserSpeechPlayer(text, {
        lang: 'bn',
        rate: rateRef.current,
        onEnd: () => {
          setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
          stopAudio()
        },
      })
      browserPlayerRef.current = player
      setSpeechMode('browser')
      setSpeechPaused(false)
      setSpeechTime({ cur: 0, dur: player.duration })
      setPlayingIdx(idx)
      if (idx === null) setVoiceState((v) => (v === 'idle' ? 'speaking' : v))
      player.start()
      stopSpeechTicker()
      speechTickRef.current = window.setInterval(() => {
        const p = browserPlayerRef.current
        if (!p) return stopSpeechTicker()
        setSpeechTime({ cur: p.getTime(), dur: p.duration })
      }, 250)
    }
    try {
      // Reuse a cached take for this message when the speed still matches.
      let url = ''
      let fromCache = false
      if (idx != null) {
        const cached = audioCacheRef.current.get(idx)
        if (cached && cached.rate === rateRef.current) { url = cached.url; fromCache = true }
      }
      if (!fromCache) url = await api.voice.speak(text, rateRef.current)
      setLoadingIdx(null)
      if (!url) return
      if (recorderRef.current?.isRecording()) { if (!fromCache) URL.revokeObjectURL(url); return }
      audioUrlRef.current = url
      if (idx != null && !fromCache) audioCacheRef.current.set(idx, { url, rate: rateRef.current })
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
      setPlayingIdx(idx)
      if (idx === null) setVoiceState((v) => (v === 'idle' ? 'speaking' : v))
      await audio.play()
    } catch (e: any) {
      // Bangla-heavy text: the server engine refuses it — use the browser's voice.
      if (e?.status === 422 || e?.message === 'voice-unsupported-language' || e?.code === 'BANGLA') {
        setLoadingIdx(null)
        playInBrowser()
        return
      }
      setLoadingIdx(null)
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
      setSpeechTime((s) => ({ cur: browserPlayerRef.current?.getTime() ?? s.cur, dur: s.dur }))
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

  const toggleMic = async () => {
    if (sending || voiceState === 'transcribing') return
    const recorder = recorderRef.current
    if (!recorder) return
    if (voiceState === 'listening') {
      // Tap again: stop → transcribe → auto-send (hands-free)
      setVoiceState('transcribing')
      try {
        const { base64, durationMs } = await recorder.stop()
        if (durationMs < 400 || !base64) { setVoiceState('idle'); return }
        const text = (await api.voice.transcribe(base64) || '').trim()
        if (!text) { setVoiceState('idle'); return }
        const combined = (input.trim() ? input.trim() + ' ' : '') + text
        setVoiceState('idle')
        send(combined)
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

  const cancelVoice = () => {
    recorderRef.current?.cancel()
    setVoiceState('idle')
  }

  const toggleSpeaker = () => {
    const next = !speakerOn
    setSpeakerOn(next)
    speakerOnRef.current = next
    savePrefs({ autoSpeak: next, rate: voiceRate })
    if (!next) {
      stopAudio()
      setVoiceState((v) => (v === 'speaking' ? 'idle' : v))
    }
  }

  const setRate = (r: number) => {
    setVoiceRate(r)
    rateRef.current = r
    savePrefs({ autoSpeak: speakerOn, rate: r })
  }

  const closeChat = () => {
    setOpen(false)
    stopAudio()
    recorderRef.current?.cancel()
    setVoiceState('idle')
    setSettingsOpen(false)
  }

  // Release the speech ticker on unmount
  useEffect(() => stopSpeechTicker, [stopSpeechTicker])

  const accent = accentColor
  const logo = logoUrl || '/logo.png'
  const t = (en: string, bn: string) => (language === 'bn' ? bn : en)
  const fresh = messages.length <= 1 // only the welcome message so far

  const SUGGESTIONS = [
    t('What phones are in stock?', 'কোন কোন ফোন স্টকে আছে?'),
    t('How long does delivery take?', 'ডেলিভারিতে কত সময় লাগে?'),
    t('What is the refund policy?', 'রিফান্ড পলিসি কী?'),
  ]

  // Auto-grow the textarea as the visitor types.
  const autoGrow = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }

  return (
    <>
      {/* Launcher */}
      {!preview && (
        <button
          onClick={() => (open ? closeChat() : setOpen(true))}
          className="fixed size-14 rounded-full shadow-xl flex items-center justify-center transition-transform hover:scale-105 active:scale-95 z-50"
          style={{ background: `linear-gradient(135deg, ${accent}, ${shade(accent, -15)})`, [position.includes('left') ? 'left' : 'right']: '20px', bottom: '20px' } as any}
          aria-label={open ? 'Close chat' : 'Open chat'}
        >
          {open ? <X className="size-6 text-white" /> : (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
            </svg>
          )}
          <span className="absolute top-0.5 right-0.5 size-2.5 rounded-full bg-green-400 border-2 border-white pulse-dot" />
        </button>
      )}

      {/* Panel */}
      {open && (
        <div
          className={cn('fixed z-50 flex flex-col bg-white shadow-2xl rounded-2xl overflow-hidden border border-black/5', preview ? 'widget-preview-dock' : 'w-[400px] h-[640px] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-7rem)]')}
        >
          {/* Header */}
          <div className="p-3.5 flex items-center gap-3 text-white shrink-0 relative" style={{ background: `linear-gradient(135deg, ${accent}, ${shade(accent, -15)})` }}>
            <div className="relative shrink-0">
              <img src={logo} alt="" className="size-10 rounded-xl bg-white/15 object-cover border border-white/25" />
              <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-green-400 border-2 border-white/80" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] font-semibold truncate" style={{ letterSpacing: '-0.01em' }}>{widgetName}</div>
              <div className="text-[11.5px] opacity-90 flex items-center gap-1.5 mt-0.5">
                <span className="size-1.5 rounded-full bg-green-300 animate-pulse" /> Online · replies instantly
              </div>
            </div>

            {/* Voice settings */}
            <div className="relative" ref={settingsRef}>
              <button
                onClick={() => setSettingsOpen((o) => !o)}
                aria-label="Voice settings"
                aria-expanded={settingsOpen}
                className={cn('size-8 rounded-lg flex items-center justify-center transition-colors', settingsOpen ? 'bg-white/25' : 'bg-white/12 hover:bg-white/22')}
              >
                <Settings2 className="size-4" />
              </button>
              {settingsOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-gray-100 bg-white p-3 shadow-2xl text-gray-900 animate-fade-in-up z-10">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-400 px-0.5 mb-2">Voice settings</div>
                  <button
                    onClick={toggleSpeaker}
                    className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 hover:bg-gray-50 transition-colors"
                  >
                    <span className="flex items-center gap-2 text-[13px] font-medium">
                      {speakerOn ? <Volume2 className="size-4" style={{ color: accent }} /> : <VolumeX className="size-4 text-gray-400" />}
                      Read replies aloud
                    </span>
                    <span
                      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                      style={{ background: speakerOn ? accent : '#d4d4d8' }}
                      role="switch"
                      aria-checked={speakerOn}
                    >
                      <span className={cn('absolute size-4 rounded-full bg-white shadow transition-all', speakerOn ? 'left-[18px]' : 'left-0.5')} />
                    </span>
                  </button>
                  <div className="mt-1.5 px-2.5 py-1.5">
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-gray-600 mb-1.5">
                      <Gauge className="size-3.5" /> Voice speed
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {([0.75, 1, 1.25] as const).map((r) => (
                        <button
                          key={r}
                          onClick={() => setRate(r)}
                          className={cn('rounded-md py-1 text-[11px] font-semibold transition-colors', voiceRate === r ? 'text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200')}
                          style={voiceRate === r ? { background: accent } : {}}
                        >
                          {r === 1 ? '1x' : `${r}x`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-1.5 px-2.5 text-[10.5px] leading-snug text-gray-400">
                    Tip: tap the speaker on any reply to hear it once — voice is only generated when you ask.
                  </p>
                </div>
              )}
            </div>

            {!preview && (
              <button onClick={closeChat} className="size-8 rounded-lg bg-white/12 hover:bg-white/22 flex items-center justify-center transition-colors" aria-label="Close chat">
                <X className="size-4" />
              </button>
            )}
          </div>

          {/* Error banner */}
          {error && (
            <div className="bg-red-50 border-b border-red-100 px-3 py-2 flex items-center justify-between">
              <span className="text-xs text-red-600">{error}</span>
              <button onClick={() => { setError(null); const retry = lastFailedRef.current; if (retry) send(retry) }} className="text-xs bg-red-600 text-white rounded px-2 py-0.5">Retry</button>
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[#fafafa] scroll-thin">
            {messages.map((m, i) => {
              const read = m.role === 'customer' && i < messages.length - 1 // a reply (or later bubble) exists → delivered & read
              if (m.role === 'ai') {
                const isTyping = m.streaming && !m.content
                return (
                  <div key={i} className="flex items-end gap-2 animate-fade-in-up">
                    {isTyping ? (
                      <>
                        <img src={logo} alt="" className="size-7 rounded-full border border-gray-200 bg-white object-cover mb-0.5" />
                        <div className="flex flex-col gap-1">
                          <span className="pl-1 text-[10px] text-gray-400">{widgetName.split(' ')[0]} {t('is typing…', 'লিখছেন…')}</span>
                          <div className="flex gap-1 rounded-2xl rounded-bl-md border border-gray-200 bg-white px-3.5 py-3 shadow-sm">
                            <span className="typing-dot size-1.5 rounded-full bg-gray-400" />
                            <span className="typing-dot size-1.5 rounded-full bg-gray-400" style={{ animationDelay: '0.15s' }} />
                            <span className="typing-dot size-1.5 rounded-full bg-gray-400" style={{ animationDelay: '0.3s' }} />
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <img src={logo} alt="" className="size-7 rounded-full border border-gray-200 bg-white object-cover mb-0.5 shrink-0" />
                        <div className="max-w-[82%] min-w-0">
                          <div className="rounded-2xl rounded-bl-md border border-gray-200 bg-white px-3.5 py-2.5 text-[14px] leading-relaxed text-gray-900 shadow-sm">
                            {m.image && <img src={m.image} alt="" className="rounded-lg mb-1.5 max-w-full max-h-36 object-cover" />}
                            <div className="whitespace-pre-wrap break-words">
                              {m.content}
                              {m.streaming && <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse rounded-full" style={{ background: accent }} />}
                            </div>
                            {m.escalated && (
                              <div className="mt-1.5 text-[11px] text-gray-500 flex items-center gap-1 border-t border-gray-100 pt-1.5">
                                <Sparkles className="size-3" /> Connecting you with the support team
                              </div>
                            )}
                          </div>
                          {/* Under-bubble row: time + on-demand listen button */}
                          <div className="mt-1 flex items-center gap-1.5 pl-1">
                            <span className="text-[10px] text-gray-400 tabular-nums">{m.at ?? ''}</span>
                            {!m.streaming && m.content && (
                              <button
                                onClick={() => {
                                  if (playingIdx === i || loadingIdx === i) { stopAudio(); setLoadingIdx(null) }
                                  else speakText(m.content, i)
                                }}
                                aria-label={playingIdx === i ? 'Stop audio' : 'Listen to this reply'}
                                className="group/l flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium text-gray-400 transition-colors hover:text-gray-600"
                              >
                                {loadingIdx === i ? (
                                  <Loader2 className="size-3 animate-spin" style={{ color: accent }} />
                                ) : playingIdx === i ? (
                                  <span className="flex h-3.5 items-end gap-[2px]" aria-hidden="true">
                                    <span className="w-[3px] animate-eq rounded-full" style={{ background: accent, height: '100%' }} />
                                    <span className="w-[3px] animate-eq rounded-full" style={{ background: accent, height: '60%', animationDelay: '0.15s' }} />
                                    <span className="w-[3px] animate-eq rounded-full" style={{ background: accent, height: '85%', animationDelay: '0.3s' }} />
                                    <span className="w-[3px] animate-eq rounded-full" style={{ background: accent, height: '50%', animationDelay: '0.45s' }} />
                                  </span>
                                ) : (
                                  <Volume2 className="size-3 transition-transform group-hover/l:scale-110" />
                                )}
                                {loadingIdx === i ? t('Loading…', 'আসছে…') : playingIdx === i ? t('Stop', 'থামুন') : t('Listen', 'শুনুন')}
                              </button>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )
              }
              return (
                <div key={i} className="flex animate-fade-in-up justify-end">
                  <div className="max-w-[82%] min-w-0">
                    <div
                      className="rounded-2xl rounded-br-md px-3.5 py-2.5 text-[14px] leading-relaxed text-white shadow-sm"
                      style={{ background: `linear-gradient(135deg, ${accent}, ${shade(accent, -15)})` }}
                    >
                      {m.image && <img src={m.image} alt="" className="rounded-lg mb-1.5 max-w-full max-h-36 object-cover" />}
                      <div className="whitespace-pre-wrap break-words">{m.content}</div>
                    </div>
                    <div className="mt-1 flex items-center justify-end gap-1 pr-1">
                      <span className="text-[10px] text-gray-400 tabular-nums">{m.at ?? ''}</span>
                      {read && <CheckCheck className="size-3.5" style={{ color: accent }} aria-label="Read" />}
                    </div>
                  </div>
                </div>
              )
            })}

            {/* Starter suggestions — only while the conversation is fresh */}
            {fresh && !sending && (
              <div className="flex flex-col items-center gap-1.5 pt-1 animate-fade-in-up">
                <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-gray-400">{t('Try asking', 'জিজ্ঞাসা করুন')}</span>
                {SUGGESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => send(q)}
                    className="w-[85%] rounded-xl border border-gray-200 bg-white px-3 py-2 text-[12.5px] font-medium text-gray-600 shadow-sm transition-all hover:border-gray-300 hover:text-gray-900 active:scale-[0.98]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {showScrollDown && (
              <button onClick={() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })} className="sticky bottom-0 left-1/2 -translate-x-1/2 mx-auto block size-7 rounded-full bg-white border shadow flex items-center justify-center" aria-label="Scroll to latest">
                <ArrowDown className="size-3.5" />
              </button>
            )}
          </div>

          {/* Input */}
          <div className="border-t border-gray-100 bg-white shrink-0">
            {(voiceState !== 'idle' || playingIdx !== null) && (
              <div className="mx-3 mt-2.5 rounded-xl border border-gray-200 bg-[#fafafa] px-3 py-2">
                {voiceState === 'listening' ? (
                  <div className="flex h-6 items-center gap-2.5">
                    <span className="size-2 shrink-0 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-xs font-medium text-red-500 shrink-0">{t('Listening…', 'শুনছি…')}</span>
                    <VoiceWaveform state="listening" height={20} className="min-w-0 flex-1" getLevel={() => recorderRef.current?.getLevel() ?? 0} />
                    <button type="button" onClick={cancelVoice} aria-label="Cancel recording" className="shrink-0 text-gray-400 hover:text-gray-600 transition-colors">
                      <X className="size-4" />
                    </button>
                  </div>
                ) : voiceState === 'transcribing' ? (
                  <div className="flex h-6 items-center gap-2.5">
                    <Loader2 className="size-3.5 shrink-0 animate-spin" style={{ color: accent }} />
                    <span className="text-xs font-medium shrink-0" style={{ color: accent }}>{t('Transcribing…', 'লেখা হচ্ছে…')}</span>
                    <VoiceWaveform state="transcribing" color={accent} height={20} className="min-w-0 flex-1" />
                  </div>
                ) : (
                  <VoicePlaybackControls
                    color={accent}
                    waveform={<VoiceWaveform state={speechPaused ? 'idle' : 'speaking'} color={accent} height={20} className="min-w-0 w-full" />}
                    paused={speechPaused}
                    currentTime={speechTime.cur}
                    duration={speechTime.dur}
                    onToggle={toggleSpeechPause}
                    onSkip={skipSpeech}
                    onSeek={seekSpeech}
                    onStop={stopAudio}
                    playingLabel={t('Speaking…', 'বলা হচ্ছে…')}
                    pausedLabel={t('Paused', 'থামানো হয়েছে')}
                    loading={loadingIdx !== null && playingIdx === null && speechMode === null}
                  />
                )}
              </div>
            )}
            <div className="flex items-end gap-2 p-3">
              <button onClick={toggleMic} disabled={sending || voiceState === 'transcribing'} aria-label={voiceState === 'listening' ? 'Stop recording and send' : 'Record a voice message'} className={cn('size-10 rounded-xl flex items-center justify-center shrink-0 transition-all disabled:opacity-40', voiceState === 'listening' ? 'bg-red-500 text-white hover:bg-red-600' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-100')}>
                {voiceState === 'listening' ? <Square className="size-4" /> : <Mic className="size-[18px]" />}
              </button>
              <div className="flex-1 min-w-0 rounded-2xl border border-gray-200 bg-[#fafafa] transition-all focus-within:border-gray-300 focus-within:bg-white focus-within:shadow-sm">
                <textarea
                  ref={taRef}
                  value={input}
                  onChange={(e) => { setInput(e.target.value); autoGrow(e.target) }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                  placeholder={voiceState === 'listening' ? t('Listening…', 'শুনছি…') : (language === 'bn' ? 'বার্তা লিখুন…' : 'Type a message…')}
                  className="w-full max-h-[120px] resize-none bg-transparent px-3.5 py-2.5 text-[14.5px] leading-snug outline-none placeholder:text-gray-400 scroll-thin"
                  disabled={sending}
                  rows={1}
                  aria-label="Message"
                />
              </div>
              <button onClick={() => send()} disabled={sending || !input.trim()} className="size-10 rounded-xl flex items-center justify-center text-white shrink-0 disabled:opacity-40 transition-all hover:scale-105 active:scale-95" style={{ background: `linear-gradient(135deg, ${accent}, ${shade(accent, -15)})` }} aria-label="Send message">
                {sending ? <Loader2 className="size-[18px] animate-spin" /> : <Send className="size-[18px]" />}
              </button>
            </div>
            <div className="flex items-center justify-center pb-2">
              <span className="text-[10px] text-gray-400">Powered by AgentsLIN</span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function shade(hex: string, percent: number): string {
  try {
    const h = hex.replace('#','')
    const num = parseInt(h, 16)
    let r = (num >> 16) + Math.round(2.55 * percent)
    let g = ((num >> 8) & 0x00ff) + Math.round(2.55 * percent)
    let b = (num & 0x0000ff) + Math.round(2.55 * percent)
    r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b))
    return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')
  } catch { return hex }
}
