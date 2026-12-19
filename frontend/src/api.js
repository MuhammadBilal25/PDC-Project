// Thin client for the FastAPI backend. In dev, Vite proxies /api to http://127.0.0.1:8000.
const BASE = import.meta.env.VITE_API_URL || ''
const OFFLINE = 'Cannot reach the ParallelLab backend. Start it with "uvicorn app.main:app" (see README).'

async function request(path, options = {}) {
  let res
  try {
    res = await fetch(BASE + path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new Error(OFFLINE)
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (!data.detail && res.status >= 500) throw new Error(OFFLINE)
    throw new Error(data.detail || `Request failed (${res.status})`)
  }
  return data
}

export const api = {
  health: () => request('/api/health'),
  programs: () => request('/api/programs'),
  run: (program, variant, params) => request('/api/run', { method: 'POST', body: { program, variant, params } }),
  benchmark: (program, variant, params, workers, repeats) =>
    request('/api/benchmark', { method: 'POST', body: { program, variant, params, workers, repeats } }),
  history: () => request('/api/history'),
  clearHistory: () => request('/api/history', { method: 'DELETE' }),
}

export const speedup = (tSeq, tPar) => (tPar > 0 ? tSeq / tPar : null)
export const efficiency = (s, p) => (s != null && p > 0 ? s / p : null)
