// Shared helpers for simulations (pure functions, unit-tested in sim.test.js).

// Worker colours are CSS variables so they follow the dark / light theme (see styles.css).
export const COLORS = ['var(--w0)', 'var(--w1)', 'var(--w2)', 'var(--w3)', 'var(--w4)', 'var(--w5)', 'var(--w6)', 'var(--w7)']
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

/**
 * Two threads each increment a shared counter twice.
 * 'unsafe' interleaves read/add/write so one update is lost; 'mutex' wraps each update in lock..unlock.
 * Returns one entry per operation: { thread, op, short, counter (after the op), lost }.
 */
export function raceTrace(version = 'unsafe') {
  const unsafe = version === 'unsafe'
  const order = unsafe ? [0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 1, 1] : [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1]
  const cycle = unsafe ? ['read', 'add', 'write'] : ['lock', 'read', 'add', 'write']
  const th = [{ k: 0, reg: 0 }, { k: 0, reg: 0 }]
  let counter = 0
  return order.map((thread) => {
    const t = th[thread]
    const op = cycle[t.k]
    let lost = false
    if (op === 'read') t.reg = counter
    else if (op === 'add') t.reg += 1
    else if (op === 'write') { lost = counter >= t.reg; counter = t.reg }
    t.k = (t.k + 1) % cycle.length
    return { thread, op, short: op === 'lock' ? 'L' : op[0].toUpperCase(), counter, lost }
  })
}

/** Token value held after `hops` messages around a ring of `p` ranks, where each rank adds its rank number. */
export function ringToken(hops, p = 4) {
  let v = 0
  for (let k = 1; k <= hops; k++) v += k % p
  return v
}

/**
 * Isometric 3D chip: 8 cores in a 4 × 2 grid. busy[i] is the busy time of the thread on core i
 * (cores without a thread stay flat). Returns SVG polygons and labels in a 520 × 400 view box.
 */
export function chipGeometry(busy, scale, pal) {
  const cx = 39.84, cy = 23, ox = 208, oy = 181
  const P = (gx, gy, z) => `${(ox + (gx - gy) * cx).toFixed(1)},${(oy + (gx + gy) * cy - z).toFixed(1)}`
  const faces = [], labels = []
  const d0 = -0.45, d1x = 5.35, d1y = 2.75, th = 12
  faces.push({ pts: [P(d0, d1y, 0), P(d1x, d1y, 0), P(d1x, d1y, -th), P(d0, d1y, -th)].join(' '), fill: '#17133d', stroke: '#2e2967' })
  faces.push({ pts: [P(d1x, d0, 0), P(d1x, d1y, 0), P(d1x, d1y, -th), P(d1x, d0, -th)].join(' '), fill: '#120f33', stroke: '#2e2967' })
  faces.push({ pts: [P(d0, d0, 0), P(d1x, d0, 0), P(d1x, d1y, 0), P(d0, d1y, 0)].join(' '), fill: '#1f1a4d', stroke: '#3b3585' })
  const cores = []
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) cores.push({ id: r * 4 + c, x: c * 1.3, y: r * 1.3 })
  cores.sort((a, b) => (a.x + a.y) - (b.x + b.y))
  const idle = ['#2a2560', '#221d52', '#1a1644']
  for (const { id, x, y } of cores) {
    const active = id < busy.length
    const h = active ? Math.max(4, (busy[id] / (scale || 1)) * 120) : 3
    const col = active ? pal : idle
    const stroke = active ? col[2] : '#2e2967'
    faces.push({ pts: [P(x, y + 1, 0), P(x + 1, y + 1, 0), P(x + 1, y + 1, h), P(x, y + 1, h)].join(' '), fill: col[1], stroke })
    faces.push({ pts: [P(x + 1, y, 0), P(x + 1, y + 1, 0), P(x + 1, y + 1, h), P(x + 1, y, h)].join(' '), fill: col[2], stroke })
    faces.push({ pts: [P(x, y, h), P(x + 1, y, h), P(x + 1, y + 1, h), P(x, y + 1, h)].join(' '), fill: col[0], stroke: active ? 'rgba(255,255,255,.2)' : '#3b3585' })
    const [tx, ty] = P(x + 0.5, y + 0.5, h).split(',').map(Number)
    labels.push({ x: tx, y: ty + 4, text: 'c' + id, fill: active ? '#120f2e' : '#8f88c8', size: active ? 11 : 10 })
  }
  return { faces, labels }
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
