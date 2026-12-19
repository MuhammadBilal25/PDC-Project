import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from '../api'

const Ctx = createContext({ health: null, programs: [], error: null, refresh: () => {} })

export function BackendProvider({ children }) {
  const [state, setState] = useState({ health: null, programs: [], error: null, loading: true })
  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }))
    try {
      const [health, programs] = await Promise.all([api.health(), api.programs()])
      setState({ health, programs, error: null, loading: false })
    } catch (e) {
      setState({ health: null, programs: [], error: e.message, loading: false })
    }
  }, [])
  useEffect(() => { refresh() }, [refresh])
  return <Ctx.Provider value={{ ...state, refresh }}>{children}</Ctx.Provider>
}

export const useBackend = () => useContext(Ctx)
