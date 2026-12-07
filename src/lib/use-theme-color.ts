'use client'

import { useEffect, useState, useCallback } from 'react'

export type ThemeColor = 'sky' | 'coral' | 'amber' | 'emerald' | 'violet' | 'rose'

export const THEME_COLORS: Array<{ id: ThemeColor; label: string; swatch: string; description: string }> = [
  { id: 'sky', label: 'Sky Blue', swatch: '#3b82f6', description: 'Clean, modern, professional' },
  { id: 'coral', label: 'Coral', swatch: '#e0533a', description: 'Warm, energetic, bold' },
  { id: 'amber', label: 'Amber', swatch: '#d97706', description: 'Friendly, warm, inviting' },
  { id: 'emerald', label: 'Emerald', swatch: '#059669', description: 'Fresh, calm, natural' },
  { id: 'violet', label: 'Violet', swatch: '#7c3aed', description: 'Creative, premium, distinctive' },
  { id: 'rose', label: 'Rose', swatch: '#e11d48', description: 'Soft, modern, approachable' },
]

const STORAGE_KEY = 'af-theme-color'

export function useThemeColor() {
  const [color, setColor] = useState<ThemeColor>('sky')

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY) as ThemeColor | null
    if (saved && THEME_COLORS.find((t) => t.id === saved)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setColor(saved)
      applyTheme(saved)
    } else {
      applyTheme('sky')
    }
  }, [])

  const setColorAndPersist = useCallback((c: ThemeColor) => {
    setColor(c)
    localStorage.setItem(STORAGE_KEY, c)
    applyTheme(c)
  }, [])

  return { color, setColor: setColorAndPersist }
}

function applyTheme(color: ThemeColor) {
  const root = document.documentElement
  // Remove all theme classes
  THEME_COLORS.forEach((t) => root.classList.remove(`theme-${t.id}`))
  // Add the selected one
  root.classList.add(`theme-${color}`)
}
