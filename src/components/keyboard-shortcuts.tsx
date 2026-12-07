'use client'

import { useEffect, useState, useRef } from 'react'
import { useApp, type View } from '@/lib/store'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Keyboard, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ShortcutGroup {
  title: string
  shortcuts: Array<{ keys: string; label: string; action?: () => void }>
}

const NAV_VIEWS: Array<{ id: View; label: string; key: string }> = [
  { id: 'home', label: 'Home', key: 'h' },
  { id: 'build', label: 'AI Builder', key: 'b' },
  { id: 'context', label: 'Business Context', key: 'c' },
  { id: 'agent', label: 'Agent', key: 'a' },
  { id: 'test', label: 'Test zone', key: 't' },
  { id: 'deploy', label: 'Deploy', key: 'd' },
  { id: 'conversations', label: 'Conversations', key: 'v' },
  { id: 'workspaces', label: 'Workspaces', key: 'w' },
  { id: 'team', label: 'Team', key: 'm' },
  { id: 'usage', label: 'Usage', key: 'u' },
  { id: 'settings', label: 'Settings', key: 's' },
]

export function KeyboardShortcuts({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { setView } = useApp()

  const groups: ShortcutGroup[] = [
    {
      title: 'Navigation',
      shortcuts: NAV_VIEWS.map((v) => ({
        keys: `G ${v.key.toUpperCase()}`,
        label: v.label,
        action: () => { setView(v.id); onOpenChange(false) },
      })),
    },
    {
      title: 'Actions',
      shortcuts: [
        { keys: '⌘ K', label: 'Open command palette' },
        { keys: '?', label: 'Show this help' },
        { keys: 'ESC', label: 'Close dialog / overlay' },
      ],
    },
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Keyboard className="size-4 text-primary" /> Keyboard shortcuts
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5 max-h-[60vh] overflow-y-auto scroll-thin">
          {groups.map((g) => (
            <div key={g.title}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 mb-2">{g.title}</div>
              <div className="space-y-1">
                {g.shortcuts.map((s, i) => (
                  <button
                    key={i}
                    onClick={s.action}
                    disabled={!s.action}
                    className={cn('w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md text-sm transition', s.action ? 'hover:bg-muted/60' : 'cursor-default')}
                  >
                    <span className="text-muted-foreground">{s.label}</span>
                    <kbd className="inline-flex items-center gap-1">
                      {s.keys.split(' ').map((k, j) => (
                        <span key={j} className="inline-flex h-5 min-w-5 items-center justify-center rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-foreground">
                          {k}
                        </span>
                      ))}
                    </kbd>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="text-[10px] text-muted-foreground pt-2 border-t">
            Tip: press <kbd className="inline-flex h-4 items-center rounded border bg-muted px-1 font-mono text-[9px]">G</kbd> then a letter to jump to any view.
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// Global keyboard shortcut listener — handles ? for help, g+key for navigation, ⌘K for palette
export function useGlobalShortcuts({ onToggleHelp, onTogglePalette }: { onToggleHelp: () => void; onTogglePalette: () => void }) {
  const { setView } = useApp()
  const gPressed = useRef(false)
  const gTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable
      // ⌘K always works
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onTogglePalette()
        return
      }
      // Don't trigger nav shortcuts from inputs
      if (isInput) return

      // ? for help
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault()
        onToggleHelp()
        return
      }

      const key = e.key.toLowerCase()
      // g-prefix navigation: press g, then a letter
      if (key === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        gPressed.current = true
        if (gTimer.current) clearTimeout(gTimer.current)
        gTimer.current = setTimeout(() => { gPressed.current = false }, 800)
        return
      }
      if (gPressed.current) {
        const match = NAV_VIEWS.find((v) => v.key === key)
        if (match) {
          e.preventDefault()
          setView(match.id)
        }
        gPressed.current = false
        if (gTimer.current) clearTimeout(gTimer.current)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onToggleHelp, onTogglePalette, setView])
}
