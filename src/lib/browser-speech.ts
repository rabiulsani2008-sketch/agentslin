/* ------------------------------------------------------------------ *
 * Browser speechSynthesis helpers (client-side).
 *
 * The server TTS engine speaks English well but garbles Bengali script
 * into nonsense syllables. When /api/voice/speak refuses a Bangla-heavy
 * text (422 voice-unsupported-language), callers fall back to the
 * browser's own voices — most devices ship a Bangla voice, and even the
 * default voice beats hour-long nonsense.
 *
 * `browserSpeak` is the one-shot version; `BrowserSpeechPlayer` adds
 * pause / resume / ±10s skip / seek on top (used by the playback UI).
 * ------------------------------------------------------------------ */

export interface BrowserSpeakOptions {
  /** Preferred language, e.g. "bn" — matches bn-BD / bn-IN voices first. */
  lang?: string
  /** Rate 0.5–2 (default 1). */
  rate?: number
  onEnd?: () => void
}

/** Pick the best available voice for a language tag ("bn" → bn-BD/bn-IN). */
function pickVoice(lang?: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null
  const voices = window.speechSynthesis.getVoices()
  if (!voices.length || !lang) return null
  const l = lang.toLowerCase()
  return (
    voices.find((v) => v.lang?.toLowerCase() === l) ??
    voices.find((v) => v.lang?.toLowerCase().startsWith(l)) ??
    null
  )
}

/**
 * Speak text once with the browser's speechSynthesis. Returns true when
 * synthesis actually started; `onEnd` fires when it finishes or fails.
 */
export function browserSpeak(text: string, opts: BrowserSpeakOptions = {}): boolean {
  const { lang, rate = 1, onEnd } = opts
  if (typeof window === 'undefined' || !window.speechSynthesis || !text.trim()) {
    onEnd?.()
    return false
  }
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 900))
    utterance.rate = Math.min(2, Math.max(0.5, rate))
    if (lang) utterance.lang = lang.startsWith('bn') ? 'bn-BD' : lang
    const voice = pickVoice(lang)
    if (voice) utterance.voice = voice
    utterance.onend = () => onEnd?.()
    utterance.onerror = () => onEnd?.()
    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    onEnd?.()
    return false
  }
}

export function stopBrowserSpeak() {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel() } catch { /* already stopped */ }
  }
}

/* ------------------------------------------------------------------ *
 * BrowserSpeechPlayer — speechSynthesis with a timeline:
 * pause / resume / skip ±10s / seek, tracked via word-boundary events
 * (with a wall-clock fallback for engines without boundary events).
 * ------------------------------------------------------------------ */

/** Average spoken chars/second at rate 1 — used to map time ⇄ text offset. */
const BASE_CPS = 14

export class BrowserSpeechPlayer {
  private text: string
  private rate: number
  private cps: number
  private lang?: string
  private from = 0        // char offset the current utterance starts at
  private posAbs = 0      // last known absolute char position
  private lastMark = 0    // performance.now() when posAbs was set
  private _paused = false
  private _stopped = false
  private ended = false
  onEnd?: () => void

  constructor(text: string, opts: { lang?: string; rate?: number; onEnd?: () => void } = {}) {
    this.text = (text || '').replace(/\s+/g, ' ').trim().slice(0, 900)
    this.rate = Math.min(2, Math.max(0.5, opts.rate ?? 1))
    this.lang = opts.lang
    this.onEnd = opts.onEnd
    this.cps = BASE_CPS * this.rate
  }

  get duration(): number {
    return this.text.length / this.cps
  }

  get paused(): boolean {
    return this._paused
  }

  getTime(): number {
    if (this._stopped || this.ended) return this.posAbs / this.cps
    const extra = this._paused ? 0 : (performance.now() - this.lastMark) / 1000
    return Math.min(this.duration, this.posAbs / this.cps + extra)
  }

  private fireEnd() {
    if (this.ended) return
    this.ended = true
    this.onEnd?.()
  }

  private startUtterance(from: number) {
    if (this._stopped) return
    if (from >= this.text.length) {
      this.posAbs = this.text.length
      this.fireEnd()
      return
    }
    this.from = from
    this.posAbs = from
    this.lastMark = performance.now()
    try {
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(this.text.slice(from))
      utterance.rate = this.rate
      if (this.lang) utterance.lang = this.lang.startsWith('bn') ? 'bn-BD' : this.lang
      const voice = pickVoice(this.lang)
      if (voice) utterance.voice = voice
      utterance.onboundary = (e) => {
        this.posAbs = Math.max(this.posAbs, from + (e.charIndex ?? 0))
        this.lastMark = performance.now()
      }
      utterance.onend = () => { if (!this._stopped) this.fireEnd() }
      utterance.onerror = () => { if (!this._stopped) this.fireEnd() }
      window.speechSynthesis.speak(utterance)
    } catch {
      this.fireEnd()
    }
  }

  start() {
    this._stopped = false
    this.startUtterance(0)
  }

  pause() {
    if (this._paused || this._stopped || this.ended) return
    this._paused = true
    this.posAbs = Math.round(this.getTime() * this.cps)
    this.lastMark = performance.now()
    try { window.speechSynthesis.pause() } catch { /* engine busy */ }
  }

  resume() {
    if (!this._paused || this._stopped || this.ended) return
    this._paused = false
    this.lastMark = performance.now()
    try { window.speechSynthesis.resume() } catch { /* engine busy */ }
  }

  /** Skip ±seconds (negative rewinds); restarts at a word boundary. */
  skip(deltaSec: number) {
    if (this._stopped || this.ended) return
    const target = Math.min(Math.max(0, this.getTime() + deltaSec), Math.max(0, this.duration - 0.25))
    let charTarget = Math.round(target * this.cps)
    if (charTarget > 0 && charTarget < this.text.length) {
      const wordStart = this.text.lastIndexOf(' ', charTarget) + 1
      if (wordStart > 0) charTarget = wordStart
    }
    this._paused = false
    this.startUtterance(Math.min(charTarget, this.text.length - 1))
  }

  /** Seek to a 0–1 fraction of the text. */
  seekTo(ratio: number) {
    if (this._stopped || this.ended) return
    const r = Math.min(1, Math.max(0, ratio))
    this.skip(r * this.duration - this.getTime())
  }

  stop() {
    this._stopped = true
    this._paused = false
    try { window.speechSynthesis.cancel() } catch { /* already stopped */ }
  }
}
