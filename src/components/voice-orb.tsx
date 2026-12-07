'use client'

import { useEffect, useRef, useState, useCallback, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api-client'
import { createVoiceRecorder, type VoiceRecorder } from '@/lib/voice-recorder'
import { cn } from '@/lib/utils'

type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'done' | 'error'

interface VoiceOrbProps {
  size?: number
  activeSize?: number
  onTranscript?: (text: string, isFinal: boolean) => void
  onStateChange?: (state: OrbState) => void
  disabled?: boolean
  label?: string
  className?: string
  logoUrl?: string
}

function isVoiceSupported(): boolean {
  if (typeof window === 'undefined') return false
  const hasAudioContext =
    typeof window.AudioContext !== 'undefined' ||
    typeof (window as any).webkitAudioContext !== 'undefined'
  const hasMicApi =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  return hasMicApi && hasAudioContext
}

const subscribeNoop = () => () => {}
const assumeSupported = () => true

export function VoiceOrb({
  size = 36,
  activeSize = 72,
  onTranscript,
  onStateChange,
  disabled,
  label = 'Voice input',
  className,
  logoUrl = '/logo.png',
}: VoiceOrbProps) {
  const [state, setState] = useState<OrbState>('idle')
  // SSR renders "supported", then syncs to the real browser capability without an effect
  const supported = useSyncExternalStore(subscribeNoop, isVoiceSupported, assumeSupported)
  const recorderRef = useRef<VoiceRecorder | null>(null)
  if (recorderRef.current == null) recorderRef.current = createVoiceRecorder()
  const stateRef = useRef<OrbState>('idle')
  const onTranscriptRef = useRef(onTranscript)
  const logoRef = useRef<HTMLImageElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const levelRafRef = useRef<number | null>(null)
  const timerRef = useRef<number | null>(null)
  const toggleBusyRef = useRef(false)

  useEffect(() => { stateRef.current = state; onStateChange?.(state) }, [state, onStateChange])
  // Keep the latest callback without re-running the recording flow
  useEffect(() => { onTranscriptRef.current = onTranscript })

  const stopLevelLoop = useCallback(() => {
    if (levelRafRef.current != null) {
      cancelAnimationFrame(levelRafRef.current)
      levelRafRef.current = null
    }
    // Reset the imperatively-driven transforms so CSS/state styling takes over again
    if (logoRef.current) logoRef.current.style.transform = ''
    if (buttonRef.current) buttonRef.current.style.removeProperty('--audio-level')
  }, [])

  const startLevelLoop = useCallback(() => {
    const update = () => {
      const level = recorderRef.current?.getLevel() ?? 0
      if (logoRef.current) logoRef.current.style.transform = `scale(${1 + level * 0.18})`
      if (buttonRef.current) buttonRef.current.style.setProperty('--audio-level', String(level))
      levelRafRef.current = requestAnimationFrame(update)
    }
    update()
  }, [])

  // Fully release mic + timers on unmount
  useEffect(() => {
    return () => {
      stopLevelLoop()
      recorderRef.current?.cancel()
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [stopLevelLoop])

  const setStateSoon = useCallback((next: OrbState, revertTo: OrbState, ms: number) => {
    setState(next)
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setState(revertTo), ms)
  }, [])

  const toggle = useCallback(async () => {
    if (disabled || !supported || toggleBusyRef.current) return
    const recorder = recorderRef.current
    if (!recorder) return
    const s = stateRef.current

    if (s === 'listening') {
      // Tap again: stop recording → transcribe on the server → emit final text
      toggleBusyRef.current = true
      stopLevelLoop()
      setState('thinking')
      try {
        const { base64, durationMs } = await recorder.stop()
        if (durationMs < 400 || !base64) {
          // Too short to be speech — ignore silently
          setState('idle')
          return
        }
        const text = (await api.voice.transcribe(base64) || '').trim()
        if (text) onTranscriptRef.current?.(text, true)
        setStateSoon('done', 'idle', 1200)
      } catch (e: any) {
        recorder.cancel()
        toast.error(e?.message || 'Transcription failed')
        setStateSoon('error', 'idle', 1800)
      } finally {
        toggleBusyRef.current = false
      }
    } else if (s === 'thinking') {
      // Transcription in flight — ignore taps
      return
    } else {
      // idle / done / error / speaking → start a fresh recording
      toggleBusyRef.current = true
      // Cancel any pending done/error → idle revert so it can't interrupt the new recording
      if (timerRef.current) { window.clearTimeout(timerRef.current); timerRef.current = null }
      try {
        await recorder.start()
        setState('listening')
        startLevelLoop()
      } catch (e: any) {
        toast.error(e?.message || 'Could not start voice input')
        setStateSoon('error', 'idle', 1800)
      } finally {
        toggleBusyRef.current = false
      }
    }
  }, [disabled, supported, startLevelLoop, stopLevelLoop, setStateSoon])

  const currentSize = state === 'idle' ? size : activeSize

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={toggle}
      disabled={disabled || !supported}
      aria-label={supported ? label : 'Voice input not supported'}
      title={supported ? label : 'Voice input not supported'}
      className={cn('voice-orb-logo focus-ring rounded-full transition-all', disabled && 'opacity-40 cursor-not-allowed', className)}
      data-state={state}
    >
      {/* Pulsing rings when active */}
      {(state === 'listening' || state === 'speaking') && (
        <>
          <span className="voice-ring" style={{ animationDelay: '0s' }} />
          <span className="voice-ring" style={{ animationDelay: '0.4s' }} />
          <span className="voice-ring" style={{ animationDelay: '0.8s' }} />
        </>
      )}
      {/* Logo image (scale while listening is driven imperatively by the level loop) */}
      <img
        ref={logoRef}
        src={logoUrl}
        alt=""
        className="voice-logo-img"
        style={{ width: currentSize, height: currentSize }}
      />
      {/* Glow overlay when active */}
      {state !== 'idle' && <span className="voice-glow" />}
      {(state === 'listening' || state === 'thinking') && (
        <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[10px] font-medium text-primary whitespace-nowrap">
          {state === 'listening' ? 'listening…' : 'transcribing…'}
        </span>
      )}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Spoken replies — real server-side TTS with a speechSynthesis fallback */

let speakAudio: HTMLAudioElement | null = null
let speakUrl: string | null = null
let speakToken = 0

function cleanupSpeakAudio() {
  if (speakAudio) {
    try { speakAudio.pause() } catch { /* already paused */ }
    speakAudio.onended = null
    speakAudio.onerror = null
    speakAudio = null
  }
  if (speakUrl) {
    URL.revokeObjectURL(speakUrl)
    speakUrl = null
  }
}

function fallbackSpeak(text: string, onEnd?: () => void, lang?: string) {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    onEnd?.()
    return
  }
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = 1.05
    if (lang) utterance.lang = lang.startsWith('bn') ? 'bn-BD' : lang
    utterance.onend = () => onEnd?.()
    utterance.onerror = () => onEnd?.()
    window.speechSynthesis.speak(utterance)
  } catch {
    onEnd?.()
  }
}

/** Speak text through the real TTS endpoint; falls back to the browser voice if unavailable.
 * Bangla-heavy text is refused by the server engine (it would garble it) — the
 * browser's Bangla speechSynthesis voice takes over instead. */
export async function speak(text: string, onEnd?: () => void) {
  if (typeof window === 'undefined') return
  stopSpeaking()
  const token = ++speakToken
  const clean = text.replace(/[*#`_]/g, '').replace(/\n+/g, '. ').slice(0, 900).trim()
  if (!clean) {
    onEnd?.()
    return
  }
  const stale = () => token !== speakToken
  try {
    const url = await api.voice.speak(clean, 1.0)
    if (stale()) {
      // A newer speak() call won — discard this audio
      URL.revokeObjectURL(url)
      return
    }
    speakUrl = url
    const audio = new Audio(url)
    speakAudio = audio
    audio.onended = () => {
      if (stale()) return
      cleanupSpeakAudio()
      onEnd?.()
    }
    audio.onerror = () => {
      if (stale()) return
      cleanupSpeakAudio()
      fallbackSpeak(clean, onEnd)
    }
    await audio.play()
  } catch (e: any) {
    if (stale()) return
    cleanupSpeakAudio()
    // Bangla text — the server engine refuses it; use the browser's Bangla voice.
    if (e?.status === 422 || e?.message === 'voice-unsupported-language' || e?.code === 'BANGLA') {
      fallbackSpeak(clean, onEnd, 'bn')
      return
    }
    fallbackSpeak(clean, onEnd)
  }
}

export function stopSpeaking() {
  speakToken++
  cleanupSpeakAudio()
  if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel()
}
