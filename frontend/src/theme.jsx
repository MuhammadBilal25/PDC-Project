import { createContext, useCallback, useContext, useEffect, useState } from 'react'

// Dark is the default "control room" look; light is projector mode for classrooms.
const KEY = 'parallellab-theme'
const Ctx = createContext({ theme: 'dark', toggle: () => {} })

const initial = () => {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(initial)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem(KEY, theme) } catch { /* private mode */ }
  }, [theme])
  const toggle = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), [])
  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>
}

export const useTheme = () => useContext(Ctx)

/** Concrete colours for Chart.js, which cannot read CSS variables. Kept in step with styles.css. */
export const PALETTE = {
  dark: { text: '#8a93a6', grid: '#1a1e28', accent: '#c5f04a', c1: '#5cd3ff', c2: '#ff8b3d', violet: '#b79cff', ok: '#3ddc84', muted: '#5d6577', faint: '#2a3040' },
  light: { text: '#525c6b', grid: '#e5e8ec', accent: '#3f6212', c1: '#0369a1', c2: '#c2410c', violet: '#6d28d9', ok: '#15803d', muted: '#8a93a6', faint: '#d5dae1' },
}

export const usePalette = () => PALETTE[useTheme().theme] || PALETTE.dark
