// Shared helpers for simulations (pure functions, unit-tested in sim.test.js).

export const COLORS = ['#4f46e5', '#0891b2', '#16a34a', '#d97706', '#db2777', '#7c3aed', '#dc2626', '#0d9488']
export const color = (i) => COLORS[i % COLORS.length]

export function rng(seed = 1) {
  let s = seed >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export const randomArray = (n, seed = 7, max = 99) => {
  const r = rng(seed)
  return Array.from({ length: n }, () => 1 + Math.floor(r() * max))
}

/** Split n items into p contiguous blocks: [[lo, hi), ...] */
export function blocks(n, p) {
  return Array.from({ length: p }, (_, k) => [Math.floor((n * k) / p), Math.floor((n * (k + 1)) / p)])
}

export function clampInt(v, lo, hi, def) {
  const x = parseInt(v, 10)
  if (Number.isNaN(x)) return def
  return Math.max(lo, Math.min(hi, x))
}

/**
 * Schedule tasks (array of costs) onto p workers.
 * policy: 'static' (contiguous blocks), 'cyclic' (round robin), 'dynamic' (next free worker takes next chunk),
 *         'guided' (chunk = ceil(remaining / p), at least minChunk).
 * Returns { segments: [{worker, task, start, end}], finish: [..per worker], makespan }
 */
export function schedule(costs, p, policy = 'static', chunk = 1) {
  const n = costs.length
  const segs = []
  const finish = new Array(p).fill(0)
  const run = (w, t) => {
    segs.push({ worker: w, task: t, start: finish[w], end: finish[w] + costs[t] })
    finish[w] += costs[t]
  }
  if (policy === 'static' || policy === 'cyclic') {
    if (policy === 'static' && chunk <= 1) {
      blocks(n, p).forEach(([lo, hi], w) => { for (let t = lo; t < hi; t++) run(w, t) })
    } else {
      const c = Math.max(1, chunk)
      for (let start = 0, k = 0; start < n; start += c, k++) {
        const w = k % p
        for (let t = start; t < Math.min(n, start + c); t++) run(w, t)
      }
    }
  } else {
    let next = 0
    while (next < n) {
      let w = 0
      for (let i = 1; i < p; i++) if (finish[i] < finish[w]) w = i
      const c = policy === 'guided' ? Math.max(chunk, Math.ceil((n - next) / p)) : Math.max(1, chunk)
      for (let t = next; t < Math.min(n, next + c); t++) run(w, t)
      next += c
    }
  }
  return { segments: segs, finish, makespan: Math.max(0, ...finish) }
}

/** Amdahl's law with an optional per-worker overhead (fraction of T1 added per extra worker). */
export function amdahl(serialFraction, p, overhead = 0) {
  const t = serialFraction + (1 - serialFraction) / p + overhead * (p - 1)
  return 1 / t
}

/** Merge two sorted arrays, recording each comparison as a step. */
export function mergeSteps(a, b) {
  const out = []
  const steps = []
  let i = 0, j = 0
  while (i < a.length || j < b.length) {
    const takeA = j >= b.length || (i < a.length && a[i] <= b[j])
    out.push(takeA ? a[i++] : b[j++])
    steps.push(out.slice())
  }
  return steps
}
