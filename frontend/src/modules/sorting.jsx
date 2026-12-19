import { useMemo, useState } from 'react'
import { BenchmarkPanel, ExecutionPanel } from '../components/Execution'
import ModulePage from '../components/ModulePage'
import { Controls, Narration, usePlayer } from '../components/Player'
import { Code, NumberInput, Select, Stat } from '../components/ui'
import { blocks, color, randomArray } from '../sim'

function mergeArr(a, b) {
  const out = []
  let i = 0, j = 0, cmp = 0
  while (i < a.length && j < b.length) { cmp++; out.push(a[i] <= b[j] ? a[i++] : b[j++]) }
  return { out: out.concat(a.slice(i), b.slice(j)), cmp }
}

/** Bottom-up merge sort passes over one chunk; returns snapshots after each pass and comparisons per pass. */
function passes(chunk) {
  let cur = chunk.map((x) => [x])
  const snaps = []
  while (cur.length > 1) {
    const next = []
    let cmp = 0
    for (let k = 0; k < cur.length; k += 2) {
      if (k + 1 < cur.length) { const m = mergeArr(cur[k], cur[k + 1]); next.push(m.out); cmp += m.cmp } else next.push(cur[k])
    }
    cur = next
    snaps.push({ arr: cur.flat(), runs: cur.map((r) => r.length), cmp })
  }
  return snaps
}

export function sortFrames(data, p) {
  const n = data.length
  const ranges = blocks(n, p)
  const owner = data.map((_, k) => ranges.findIndex(([lo, hi]) => k >= lo && k < hi))
  const frames = [
    { arr: data, owner, group: owner, msg: `Unsorted input of ${n} values.`, event: 'Input generated', phase: 'Input' },
    { arr: data, owner, group: owner, msg: `Split: the array is divided into ${p} chunks of about ${Math.ceil(n / p)} values; each worker owns one chunk.`, event: `Split into ${p} chunks`, phase: 'Split' },
  ]
  // Phase 1: concurrent local sorts, one merge pass per frame for every worker
  const perWorker = ranges.map(([lo, hi]) => passes(data.slice(lo, hi)))
  const depth = Math.max(0, ...perWorker.map((s) => s.length))
  let arr = data.slice()
  let par = 0
  for (let d = 0; d < depth; d++) {
    let maxCmp = 0
    ranges.forEach(([lo], w) => {
      const s = perWorker[w][d]
      if (s) { arr.splice(lo, s.arr.length, ...s.arr); maxCmp = Math.max(maxCmp, s.cmp) }
    })
    par += maxCmp
    frames.push({ arr: arr.slice(), owner, group: owner, phase: 'Local sort', msg: `Phase 1, pass ${d + 1}: all ${p} workers merge runs inside their own chunk at the same time.`, event: `pass ${d + 1}: workers sorted runs of size ${2 ** (d + 1)} concurrently`, par })
  }
  // Phase 2: tree merge of sorted chunks
  let runs = ranges.map(([lo, hi]) => ({ lo, hi }))
  let level = 1
  while (runs.length > 1) {
    const next = []
    let maxCmp = 0
    const group = arr.map(() => 0)
    for (let k = 0; k < runs.length; k += 2) {
      if (k + 1 < runs.length) {
        const a = runs[k], b = runs[k + 1]
        const m = mergeArr(arr.slice(a.lo, a.hi), arr.slice(b.lo, b.hi))
        arr.splice(a.lo, m.out.length, ...m.out)
        maxCmp = Math.max(maxCmp, m.cmp)
        next.push({ lo: a.lo, hi: b.hi, w: k })
      } else next.push({ ...runs[k], w: k })
    }
    next.forEach((r, gi) => { for (let x = r.lo; x < r.hi; x++) group[x] = r.w ?? gi })
    par += maxCmp
    const merges = Math.floor(runs.length / 2)
    frames.push({ arr: arr.slice(), owner, group, phase: 'Merge', msg: `Phase 2, merge level ${level}: ${merges} pair(s) of sorted chunks are merged concurrently; ${runs.length - merges} worker(s) become idle.`, event: `merge level ${level}: ${merges} concurrent merge(s)`, par })
    runs = next
    level++
  }
  const seqCmp = passes(data).reduce((a, s) => a + s.cmp, 0)
  frames.push({ arr, owner, group: arr.map(() => 0), phase: 'Done', done: true, par, msg: `Sorted. Parallel critical path ≈ ${par} comparisons vs ${seqCmp} for sequential merge sort.`, event: 'Result verified as sorted' })
  return { frames, seqCmp, parCmp: par }
}

const SNIPPET = `// Phase 1: sort chunks concurrently
for (int i = 0; i < p; i++)
    pthread_create(&th[i], NULL, run_job, &(job_t){a, tmp, bounds[i], 0, bounds[i+1], 0});
for (int i = 0; i < p; i++) pthread_join(th[i], NULL);

// Phase 2: merge pairs of sorted runs, level by level
for (int width = 1; width < p; width *= 2) {
    for (int i = 0; i + width < p; i += 2 * width)   // each merge in its own thread
        merge(a, tmp, bounds[i], bounds[i + width], bounds[min(i + 2*width, p)]);
}`

export function SortingModule({ mod }) {
  const [n, setN] = useState(24)
  const [p, setP] = useState(4)
  const [seed, setSeed] = useState(7)
  const data = useMemo(() => randomArray(n, seed, 99), [n, seed])
  const { frames, seqCmp, parCmp } = useMemo(() => sortFrames(data, p), [data, p])
  const pl = usePlayer(frames, [data, p])
  const f = pl.frame
  const max = Math.max(...data)
  const sorted = data.slice().sort((a, b) => a - b)
  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Array size" min={4} max={64} value={n} onChange={setN} />
        <Select label="Workers" value={String(p)} onChange={(v) => setP(+v)} options={['1', '2', '3', '4', '8']} />
        <NumberInput label="Random seed" min={1} max={9999} value={seed} onChange={setSeed} />
      </div>
      <Controls player={pl} />
      <div className="phase-strip">{['Input', 'Split', 'Local sort', 'Merge', 'Done'].map((ph) => <span key={ph} className={f.phase === ph ? 'on' : ''}>{ph}</span>)}</div>
      <div className="bars">
        {f.arr.map((v, k) => (
          <div key={k} className="bar" style={{ height: `${(v / max) * 100}%`, '--c': f.done ? 'var(--ok)' : f.phase === 'Input' ? 'var(--neutral)' : color(f.group[k]) }} title={v}>
            {n <= 32 && <span>{v}</span>}
          </div>
        ))}
      </div>
      <div className="stats">
        <Stat label="Sequential comparisons" value={seqCmp} />
        <Stat label="Parallel critical path" value={parCmp} />
        <Stat label="Ideal step speedup" value={`${(seqCmp / parCmp).toFixed(2)}×`} tone="ok" />
        <Stat label="Matches sequential sort" value={f.done ? (JSON.stringify(f.arr) === JSON.stringify(sorted) ? 'Yes' : 'No') : '…'} tone={f.done ? 'ok' : ''} />
      </div>
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p><b>Merge sort</b> is naturally parallel: the array is split into parts, each part is sorted independently (here, by a different worker), and sorted parts are merged. The final merge levels use fewer and fewer workers, which limits the achievable speedup — a practical example of <i>Amdahl's law</i>.</p>}
      concepts={[['Divide', 'Split into p chunks of n/p elements.'], ['Conquer in parallel', 'Each worker sorts its chunk: O((n/p) log(n/p)).'], ['Merge tree', 'log₂ p merge levels; the last level is a single O(n) merge.'], ['Correctness', 'The result must equal the sequential sort.']]}
      simulation={sim}
      execution={<>
        <ExecutionPanel program="sort" initialVariant="pthreads" />
        <h3>Sequential vs parallel merge sort</h3>
        <BenchmarkPanel program="sort" />
      </>}
      code={<Code>{SNIPPET}</Code>}
    />
  )
}
