// Client-side voice recorder that captures mic audio and produces a base64-encoded
// 16-bit PCM WAV — the format the /api/voice/transcribe ASR endpoint expects.
// MediaRecorder (webm/opus) is deliberately NOT used: most ASR backends can't read it.

export interface VoiceRecorderResult {
  base64: string
  durationMs: number
  sampleRate: number
}

export interface VoiceRecorder {
  /** Requests mic access and starts collecting audio. Throws with a friendly message on failure. */
  start(): Promise<void>
  /** Stops recording, encodes the captured audio to WAV and returns it as base64. */
  stop(): Promise<VoiceRecorderResult>
  /** Stops recording and discards everything without allocating an encoding. */
  cancel(): void
  /** Current 0..1 loudness (from the analyser's lower frequency bins) — drives the live waveform. */
  getLevel(): number
  isRecording(): boolean
}

function encodeWav(chunks: Float32Array[], totalSamples: number, sampleRate: number): Blob {
  const bytesPerSample = 2
  const dataSize = totalSamples * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }

  // RIFF header
  writeString(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(8, 'WAVE')
  // fmt chunk (PCM, mono, 16-bit)
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerSample, true) // byte rate
  view.setUint16(32, bytesPerSample, true) // block align
  view.setUint16(34, 16, true) // bits per sample
  writeString(36, 'data')
  view.setUint32(40, dataSize, true)

  // Interleave samples (mono → straight copy), clamped to [-1, 1]
  let offset = 44
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const s = Math.max(-1, Math.min(1, chunk[i]))
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      offset += bytesPerSample
    }
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      resolve(result.split(',')[1] || '')
    }
    reader.onerror = () => reject(new Error('Could not encode the recording'))
    reader.readAsDataURL(blob)
  })
}

export function createVoiceRecorder(): VoiceRecorder {
  let stream: MediaStream | null = null
  let ctx: AudioContext | null = null
  let analyser: AnalyserNode | null = null
  let levelData: Uint8Array<ArrayBuffer> | null = null
  let chunks: Float32Array[] = []
  let totalSamples = 0
  let sampleRate = 0
  let recording = false
  let starting = false

  const teardown = () => {
    try { stream?.getTracks().forEach((t) => t.stop()) } catch { /* already stopped */ }
    stream = null
    try { ctx?.close().catch(() => {}) } catch { /* already closed */ }
    ctx = null
    analyser = null
    levelData = null
  }

  return {
    async start() {
      if (recording || starting) return
      if (typeof window === 'undefined') throw new Error('Voice input is not supported in this browser')
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      if (!navigator.mediaDevices?.getUserMedia || !AudioCtx) {
        throw new Error('Voice input is not supported in this browser')
      }
      starting = true
      try {
        let media: MediaStream
        try {
          media = await navigator.mediaDevices.getUserMedia({ audio: true })
        } catch (e: any) {
          if (e?.name === 'NotAllowedError' || e?.name === 'PermissionDeniedError' || e?.name === 'SecurityError') {
            throw new Error('Microphone permission is needed for voice input')
          }
          if (e?.name === 'NotFoundError' || e?.name === 'DevicesNotFoundError') {
            throw new Error('No microphone was found on this device')
          }
          throw new Error(e?.message || 'Could not access the microphone')
        }

        try {
          stream = media
          ctx = new AudioCtx() as AudioContext
          if (ctx.state === 'suspended') {
            try { await ctx.resume() } catch { /* resume best-effort */ }
          }
          sampleRate = ctx.sampleRate

          const source = ctx.createMediaStreamSource(media)

          // Analyser feeds the live waveform level meter
          analyser = ctx.createAnalyser()
          analyser.fftSize = 256
          analyser.smoothingTimeConstant = 0.75
          levelData = new Uint8Array(analyser.frequencyBinCount)
          source.connect(analyser)

          // ScriptProcessorNode is deprecated but universally supported (AudioWorklet
          // needs a separate module file). Routed through a silent gain node so the
          // processor keeps firing without echoing the mic back through the speakers.
          const processor = ctx.createScriptProcessor(4096, 1, 1)
          processor.onaudioprocess = (ev) => {
            if (!recording) return
            const data = new Float32Array(ev.inputBuffer.getChannelData(0))
            chunks.push(data)
            totalSamples += data.length
          }
          const silent = ctx.createGain()
          silent.gain.value = 0
          source.connect(processor)
          processor.connect(silent)
          silent.connect(ctx.destination)

          chunks = []
          totalSamples = 0
          recording = true
        } catch (e: any) {
          teardown()
          throw new Error(e?.message || 'Could not start voice input')
        }
      } finally {
        starting = false
      }
    },

    async stop() {
      if (!recording) return { base64: '', durationMs: 0, sampleRate: sampleRate || 0 }
      recording = false
      const rate = sampleRate
      const captured = chunks
      const count = totalSamples
      chunks = []
      totalSamples = 0
      teardown()
      if (!captured.length || count <= 0 || !rate) return { base64: '', durationMs: 0, sampleRate: rate }
      const durationMs = Math.round((count / rate) * 1000)
      const blob = encodeWav(captured, count, rate)
      const base64 = await blobToBase64(blob)
      return { base64, durationMs, sampleRate: rate }
    },

    cancel() {
      recording = false
      chunks = []
      totalSamples = 0
      teardown()
    },

    getLevel() {
      if (!recording || !analyser || !levelData) return 0
      analyser.getByteFrequencyData(levelData)
      // Speech energy lives in the lower frequencies — average only the lower 60% of bins
      const bins = Math.max(1, Math.floor(levelData.length * 0.6))
      let sum = 0
      for (let i = 0; i < bins; i++) sum += levelData[i]
      return Math.min(1, sum / bins / 255)
    },

    isRecording() {
      return recording
    },
  }
}
