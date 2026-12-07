'use client'

import { useCallback, useRef, type ReactNode } from 'react'
import { Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------ *
 * Shared playback controls for spoken replies: pause/resume, skip
 * ±10 seconds, click-to-seek progress bar — like a podcast player.
 * Used by the embeddable widget and the app's live test chat.
 * ------------------------------------------------------------------ */

export function fmtAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

interface SkipButtonProps {
  dir: -1 | 1
  onClick: () => void
  color: string
  ariaLabel: string
}

/** Circular-arrow skip button with a tiny "10" in the middle. */
function SkipButton({ dir, onClick, color, ariaLabel }: SkipButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="group/skip relative flex size-7 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90"
    >
      {dir === -1 ? (
        <RotateCcw className="size-4 transition-colors" style={{ color }} />
      ) : (
        <RotateCw className="size-4 transition-colors" style={{ color }} />
      )}
      <span
        className="pointer-events-none absolute inset-0 flex items-center justify-center text-[8px] font-bold tabular-nums"
        style={{ color }}
      >
        10
      </span>
    </button>
  )
}

export interface VoicePlaybackControlsProps {
  /** Accent color (widget) — defaults to app primary. */
  color?: string
  /** Speaking waveform node rendered between the controls. */
  waveform: ReactNode
  paused: boolean
  currentTime: number
  duration: number
  onToggle: () => void
  onSkip: (delta: number) => void
  onSeek: (ratio: number) => void
  onStop: () => void
  /** Label shown when paused ("Paused") vs playing ("Speaking…" style). */
  playingLabel?: string
  pausedLabel?: string
  loading?: boolean
}

export function VoicePlaybackControls({
  color,
  waveform,
  paused,
  currentTime,
  duration,
  onToggle,
  onSkip,
  onSeek,
  onStop,
  playingLabel = 'Speaking…',
  pausedLabel = 'Paused',
  loading = false,
}: VoicePlaybackControlsProps) {
  const barRef = useRef<HTMLDivElement>(null)
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
  const accent = color ?? 'var(--primary)'

  const seekFromEvent = useCallback(
    (clientX: number) => {
      const bar = barRef.current
      if (!bar || !duration || !Number.isFinite(duration)) return
      const rect = bar.getBoundingClientRect()
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
      onSeek(ratio)
    },
    [duration, onSeek],
  )

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2 min-w-0">
        <SkipButton dir={-1} onClick={() => onSkip(-10)} color={accent} ariaLabel="Back 10 seconds" />

        <button
          type="button"
          onClick={onToggle}
          aria-label={paused ? 'Resume speech' : 'Pause speech'}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-90"
          style={{ background: accent }}
        >
          {paused ? <Play className="ml-0.5 size-4" /> : <Pause className="size-4" />}
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          {loading ? (
            <span className="shrink-0 text-xs font-medium" style={{ color: accent }}>Loading…</span>
          ) : (
            <span
              className="shrink-0 text-xs font-medium tabular-nums"
              style={{ color: accent }}
              title={paused ? pausedLabel : playingLabel}
            >
              {fmtAudioTime(currentTime)} <span className="opacity-60">/ {fmtAudioTime(duration)}</span>
            </span>
          )}
          <div className="min-w-0 flex-1">{waveform}</div>
        </div>

        <SkipButton dir={1} onClick={() => onSkip(10)} color={accent} ariaLabel="Forward 10 seconds" />

        <button
          type="button"
          onClick={onStop}
          aria-label="Stop speech"
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:text-gray-600"
        >
          <VolumeX className="size-4" />
        </button>
      </div>

      {/* Click / drag-to-seek progress bar */}
      <div
        ref={barRef}
        role="slider"
        aria-label="Seek position"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); onSkip(-5) }
          if (e.key === 'ArrowRight') { e.preventDefault(); onSkip(5) }
        }}
        onClick={(e) => seekFromEvent(e.clientX)}
        onPointerDown={(e) => {
          const move = (ev: PointerEvent) => seekFromEvent(ev.clientX)
          const up = () => {
            window.removeEventListener('pointermove', move)
            window.removeEventListener('pointerup', up)
          }
          window.addEventListener('pointermove', move)
          window.addEventListener('pointerup', up)
        }}
        className="group/bar relative -my-0.5 h-3 w-full cursor-pointer touch-none"
      >
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-black/10">
          <div
            className={cn('h-full rounded-full transition-[width] duration-150', paused && 'opacity-70')}
            style={{ width: `${pct}%`, background: accent }}
          />
        </div>
        <span
          className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow opacity-0 transition-opacity group-hover/bar:opacity-100"
          style={{ left: `${pct}%`, background: accent }}
        />
      </div>
    </div>
  )
}

/** Small inline indicator shown on a message while its audio is loading. */
export function SpeakingDot({ color }: { color?: string }) {
  return (
    <span className="flex size-3.5 items-center justify-center">
      <Volume2 className="size-3.5 animate-pulse" style={color ? { color } : undefined} />
    </span>
  )
}
