import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from './api'

const Ctx = createContext(null)

export const PALETTES = {
  prisma: { name: 'Prisma', note: 'Noche, coral y violeta. Nace del degradado iridiscente.', swatch: ['#0d0c11', '#f0ece4', '#ff4f3b', '#7b61ff'] },
  lima: { name: 'Lima', note: 'Negro absoluto y verde lima: la identidad Acopia más audaz.', swatch: ['#0a0a0a', '#f2f2f2', '#ccff00', '#2bd9a8'] },
  papel: { name: 'Papel', note: 'Papel crudo y azul ultramar: luminosa y editorial.', swatch: ['#f2eee6', '#15130f', '#2b3bff', '#ff6a3d'] },
}

export function applyPalette(p) {
  document.documentElement.dataset.palette = PALETTES[p] ? p : 'prisma'
  const meta = document.querySelector('meta[name=theme-color]')
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = cargando
  const [config, setConfig] = useState(null)
  const [toasts, setToasts] = useState([])

  const toast = useCallback((text, tone = 'info') => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, text, tone }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const r = await api('auth/me')
      setUser(r.user)
      return r.user
    } catch {
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    refresh()
    api('config')
      .then((c) => {
        setConfig(c)
        applyPalette(c.palette)
        try { localStorage.setItem('acopia.palette', c.palette) } catch { /* sin almacenamiento */ }
      })
      .catch(() => setConfig({ palette: 'prisma', currency: 'ARS', payment_instructions: '' }))
  }, [refresh])

  const logout = useCallback(async () => {
    await api('auth/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, setUser, refresh, logout, config, setConfig, toast, toasts }),
    [user, refresh, logout, config, toast, toasts],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useApp = () => useContext(Ctx)
