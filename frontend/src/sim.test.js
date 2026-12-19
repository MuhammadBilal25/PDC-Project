import { describe, expect, it } from 'vitest'
import { amdahl, blocks, chipGeometry, raceTrace, randomArray, ringToken, schedule } from './sim'
import { sortFrames } from './modules/sorting'
import { raceFrames, pcFrames, semFrames } from './modules/sync'
import { collFrames, ringFrames, deadlockFrames, p2pFrames } from './modules/mpi'
import { matFrames, makeCosts, metrics } from './modules/scheduling'
import { ompFrames } from './modules/openmp'

describe('helpers', () => {
  it('blocks cover the whole range without overlap', () => {
    const b = blocks(10, 3)
    expect(b).toEqual([[0, 3], [3, 6], [6, 10]])
  })
  it('static and dynamic schedules run every task exactly once', () => {
    const costs = randomArray(30, 3, 9)
    for (const pol of ['static', 'cyclic', 'dynamic', 'guided']) {
      const r = schedule(costs, 4, pol, 2)
      expect(r.segments.map((s) => s.task).sort((a, b) => a - b)).toEqual([...Array(30).keys()])
      expect(r.finish.reduce((a, b) => a + b)).toBe(costs.reduce((a, b) => a + b))
    }
  })
  it('dynamic beats static on heavy-first workloads', () => {
    const c = makeCosts(32, 'heavy-first')
    expect(schedule(c, 4, 'dynamic').makespan).toBeLessThan(schedule(c, 4, 'static').makespan)
    expect(metrics(schedule(c, 4, 'static'), 4).imbalance).toBeGreaterThan(0)
  })
  it('amdahl speedup', () => {
    expect(amdahl(0, 8)).toBeCloseTo(8)
    expect(amdahl(0.5, 1e9)).toBeCloseTo(2, 3)
  })
  it('race trace loses exactly one update unsafe and none with a mutex', () => {
    const u = raceTrace('unsafe')
    expect(u.at(-1).counter).toBe(3)
    expect(u.filter((o) => o.lost)).toHaveLength(1)
    const m = raceTrace('mutex')
    expect(m.at(-1).counter).toBe(4)
    expect(m.some((o) => o.lost)).toBe(false)
  })
  it('ring token matches the real mpi_ring run (4 ranks, 3 laps = 18)', () => {
    expect(ringToken(4)).toBe(6)
    expect(ringToken(12)).toBe(18)
  })
  it('chip geometry draws 8 cores, raising only the busy ones', () => {
    const pal = ['#a', '#b', '#c']
    const { faces, labels } = chipGeometry([10, 5], 10, pal)
    expect(faces).toHaveLength(3 + 8 * 3)
    expect(labels).toHaveLength(8)
    expect(labels.filter((l) => l.fill === '#120f2e')).toHaveLength(2)
  })
})

describe('simulations produce correct results', () => {
  it('parallel merge sort sorts', () => {
    const data = randomArray(37, 9)
    for (const p of [1, 2, 3, 4, 8]) {
      const { frames } = sortFrames(data, p)
      expect(frames.at(-1).arr).toEqual(data.slice().sort((a, b) => a - b))
    }
  })
  it('mutex version never loses updates; unsafe version can', () => {
    for (let seed = 1; seed < 20; seed++) expect(raceFrames(3, 4, 'mutex', seed).frames.at(-1).counter).toBe(12)
    const lost = Array.from({ length: 20 }, (_, s) => raceFrames(2, 3, 'unsafe', s + 1).frames.at(-1).counter).some((c) => c < 6)
    expect(lost).toBe(true)
  })
  it('semaphore never admits more than K threads', () => {
    const fr = semFrames(6, 2, 3, 4)
    expect(Math.max(...fr.map((f) => f.inside || 0))).toBeLessThanOrEqual(2)
    expect(fr.at(-1).th.every((t) => t.done === 3)).toBe(true)
  })
  it('producer-consumer consumes every item and respects capacity', () => {
    const fr = pcFrames(2, 3, 3, 6, 8, 4, 1)
    expect(fr.at(-1).consumed).toBe(12)
    expect(Math.max(...fr.map((f) => f.buf.length))).toBeLessThanOrEqual(3)
  })
  it('MPI simulations', () => {
    expect(collFrames(8, 'reduce').at(-1).ranks[0].data).toBe('Σ=36')
    expect(collFrames(5, 'bcast').at(-1).ranks.every((r) => r.data === 'v=42')).toBe(true)
    expect(ringFrames(5, 2).at(-1).level).toBe('ok')
    expect(deadlockFrames('deadlock').at(-1).level).toBe('bad')
    expect(deadlockFrames('sendrecv').at(-1).level).toBe('ok')
    expect(p2pFrames(4, 'nonblocking').length).toBeLessThan(p2pFrames(4, 'blocking').length)
  })
  it('matrix multiplication covers every cell once', () => {
    for (const d of ['rows', 'cyclic', 'cols', 'blocks']) {
      const { work } = matFrames(6, 4, d)
      expect(work.flat().length).toBe(36)
    }
  })
  it('openmp schedule assigns all iterations', () => {
    const { owner } = ompFrames(20, 4, 'guided', 1, 'increasing')
    expect(owner.every((o) => o >= 0 && o < 4)).toBe(true)
  })
})
