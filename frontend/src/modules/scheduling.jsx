import { useMemo, useState } from 'react'
import { BarChart } from '../components/Charts'
import ChipView from '../components/ChipView'
import { BenchmarkPanel, ExecutionPanel } from '../components/Execution'
import ModulePage from '../components/ModulePage'
import { Controls, Narration, usePlayer } from '../components/Player'
import { Code, Gantt, NumberInput, Segmented, Select, Stat } from '../components/ui'
import { blocks, color, rng, schedule } from '../sim'

/* ---------------- Module 14: Load balancing ---------------- */

export function makeCosts(n, pattern, seed = 4) {
  const r = rng(seed)
  return Array.from({ length: n }, (_, i) => {
    if (pattern === 'heavy-first') return i < n / 4 ? 6 + Math.floor(r() * 3) : 1 + Math.floor(r() * 2)
    if (pattern === 'increasing') return 1 + Math.floor((8 * i) / n)
    if (pattern === 'random') return 1 + Math.floor(r() * 8)
    return 3
  })
}

export const metrics = (res, p) => {
  const busy = res.finish
  const avg = busy.reduce((a, b) => a + b, 0) / p
  return {
    makespan: res.makespan,
    idle: busy.map((b) => res.makespan - b),
    imbalance: avg ? (Math.max(...busy) / avg - 1) * 100 : 0,
    utilization: res.makespan ? (busy.reduce((a, b) => a + b, 0) / (p * res.makespan)) * 100 : 100,
  }
}

export function LoadBalanceModule({ mod }) {
  const [n, setN] = useState(24)
  const [p, setP] = useState(4)
  const [pattern, setPattern] = useState('heavy-first')
  const [chunk, setChunk] = useState(1)
  const [chipPolicy, setChipPolicy] = useState('static')
  const costs = useMemo(() => makeCosts(n, pattern), [n, pattern])
  const st = useMemo(() => schedule(costs, p, 'static'), [costs, p])
  const dy = useMemo(() => schedule(costs, p, 'dynamic', chunk), [costs, p, chunk])
  const ms = metrics(st, p), md = metrics(dy, p)
  const T = Math.max(st.makespan, dy.makespan)
  const frames = useMemo(() => {
    const f = [{ t: 0, msg: `${n} tasks with ${pattern} costs (total work ${costs.reduce((a, b) => a + b, 0)}). Both strategies start at t=0.`, event: 'tasks created' }]
    const step = Math.max(1, Math.ceil(T / 24))
    for (let t = step; t < T + step; t += step) {
      const tt = Math.min(t, T)
      const ev = []
      if (tt >= dy.makespan && tt - step < dy.makespan) ev.push(`dynamic finished at t=${dy.makespan}`)
      if (tt >= st.makespan && tt - step < st.makespan) ev.push(`static finished at t=${st.makespan}`)
      const idleS = st.finish.filter((x) => x <= tt).length
      f.push({ t: tt, event: ev.join('; ') || null, level: ev.length ? 'ok' : '', msg: `t=${tt}: static has ${idleS}/${p} workers already idle; dynamic workers pull the next task from the shared queue as soon as they finish.` })
    }
    f.push({ t: T, event: 'comparison complete', msg: `Static finishes at ${st.makespan} with ${ms.imbalance.toFixed(0)}% imbalance; dynamic finishes at ${dy.makespan} with ${md.imbalance.toFixed(0)}% imbalance.` })
    return f
  }, [costs, p, chunk]) // eslint-disable-line
  const pl = usePlayer(frames, [costs, p, chunk])
  const rows = Array.from({ length: p }, (_, w) => `W${w}`)
  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Tasks" min={4} max={64} value={n} onChange={setN} />
        <NumberInput label="Workers" min={1} max={8} value={p} onChange={setP} />
        <Select label="Task cost pattern" value={pattern} onChange={setPattern} options={[['heavy-first', 'Heavy tasks first'], ['increasing', 'Increasing'], ['random', 'Random'], ['uniform', 'Uniform']]} />
        <NumberInput label="Dynamic chunk" min={1} max={8} value={chunk} onChange={setChunk} />
      </div>
      <div className="row" style={{ marginBottom: 16, alignItems: 'stretch' }}>
        <div style={{ flex: '1.3 1 440px' }}>
          <ChipView busy={(chipPolicy === 'static' ? st : dy).finish} scale={T} tone={chipPolicy}
            note={p < 8 ? `${p} worker${p > 1 ? 's' : ''} · ${8 - p} cores idle` : '8 workers'} />
        </div>
        <div style={{ flex: '1 1 260px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Segmented value={chipPolicy} onChange={setChipPolicy} options={[['static', 'Static blocks'], ['dynamic', 'Dynamic queue']]} label="Scheduling" />
          <p className="soft" style={{ margin: 0 }}>
            {chipPolicy === 'static'
              ? 'Each worker gets a fixed block of tasks before the run starts. With uneven costs one core towers over the rest while the others sit idle.'
              : 'An idle worker takes the next task from a shared queue, so the towers even out and every core finishes at about the same time.'}
          </p>
          <div className="stats" style={{ margin: 0 }}>
            <Stat label="Completion time" value={(chipPolicy === 'static' ? ms : md).makespan} />
            <Stat label="Load imbalance" value={`${(chipPolicy === 'static' ? ms : md).imbalance.toFixed(1)}%`} tone={(chipPolicy === 'static' ? ms : md).imbalance > 20 ? 'bad' : 'ok'} />
          </div>
        </div>
      </div>
      <Controls player={pl} />
      <div className="tasks">{costs.map((c, t) => <div key={t} className="task-chip" style={{ '--c': 'var(--neutral)', height: 18 + c * 5 }}><small>{t}</small>{c}</div>)}</div>
      <h4>Static assignment (contiguous blocks decided up front)</h4>
      <Gantt rows={rows} total={T} cursor={pl.frame.t} segments={st.segments.map((s) => ({ ...s, label: s.task }))} />
      <h4>Dynamic assignment (work queue, chunk {chunk})</h4>
      <Gantt rows={rows} total={T} cursor={pl.frame.t} segments={dy.segments.map((s) => ({ ...s, label: s.task }))} />
      <div className="grid2">
        <table className="table">
          <thead><tr><th>Metric</th><th>Static</th><th>Dynamic</th></tr></thead>
          <tbody>
            <tr><td>Completion time</td><td>{ms.makespan}</td><td>{md.makespan}</td></tr>
            <tr><td>Load imbalance</td><td>{ms.imbalance.toFixed(1)}%</td><td>{md.imbalance.toFixed(1)}%</td></tr>
            <tr><td>Utilization</td><td>{ms.utilization.toFixed(1)}%</td><td>{md.utilization.toFixed(1)}%</td></tr>
            <tr><td>Total idle time</td><td>{ms.idle.reduce((a, b) => a + b, 0)}</td><td>{md.idle.reduce((a, b) => a + b, 0)}</td></tr>
            <tr><td>Scheduling decisions</td><td>{p} (once)</td><td>{Math.ceil(n / chunk)} (at run time)</td></tr>
          </tbody>
        </table>
        <BarChart height={220} labels={rows} yTitle="time units" datasets={[
          { label: 'Static busy', data: st.finish, color: 'muted' },
          { label: 'Dynamic busy', data: dy.finish, color: 'accent' },
        ]} />
      </div>
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p><b>Load balancing</b> means keeping all workers busy until the end. With <b>static</b> scheduling the tasks are divided before execution, which is cheap but unfair when task costs differ. With <b>dynamic</b> scheduling idle workers take the next task (or chunk) from a shared queue at run time, which balances irregular work at the cost of extra synchronization. The program finishes when the <i>most loaded</i> worker finishes.</p>}
      concepts={[['Makespan', 'Completion time = slowest worker.'], ['Idle time', 'makespan − busy time of a worker.'], ['Imbalance', 'max load / average load − 1.'], ['Chunk size', 'Larger chunks → less overhead but coarser balancing.']]}
      simulation={sim}
      execution={<ExecutionPanel program="loadbal" initialVariant="static" note="Run 'static' and then 'dynamic' with the same tasks and imbalance. The chart shows the measured busy and idle time of every thread." />}
    />
  )
}

/* ---------------- Module 15: Matrix multiplication ---------------- */

function ownerOf(i, j, n, p, dist) {
  if (dist === 'rows') return blocks(n, p).findIndex(([lo, hi]) => i >= lo && i < hi)
  if (dist === 'cyclic') return i % p
  if (dist === 'cols') return blocks(n, p).findIndex(([lo, hi]) => j >= lo && j < hi)
  // 2D blocks: arrange p workers in a grid pr x pc
  let pr = Math.floor(Math.sqrt(p)); while (p % pr) pr--
  const pc = p / pr
  const bi = blocks(n, pr).findIndex(([lo, hi]) => i >= lo && i < hi)
  const bj = blocks(n, pc).findIndex(([lo, hi]) => j >= lo && j < hi)
  return bi * pc + bj
}

export function matFrames(n, p, dist) {
  const r = rng(3)
  const A = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.floor(r() * 5)))
  const B = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.floor(r() * 5)))
  const C = A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)))
  const work = Array.from({ length: p }, () => [])
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) work[ownerOf(i, j, n, p, dist)].push([i, j])
  const done = new Set()
  const frames = [{ done: new Set(), cur: [], msg: `C = A × B with ${n}×${n} matrices. Each C[i][j] = Σ A[i][k]·B[k][j] needs ${n} multiply-adds. Cells are coloured by the worker that owns them (${dist}).`, event: `distribution: ${dist}` }]
  const steps = Math.max(...work.map((w) => w.length))
  for (let s = 0; s < steps; s++) {
    const cur = work.map((w, k) => (w[s] ? { k, i: w[s][0], j: w[s][1] } : null)).filter(Boolean)
    cur.forEach((c) => done.add(`${c.i},${c.j}`))
    frames.push({ done: new Set(done), cur, msg: `Step ${s + 1}: ${cur.length} worker(s) each compute one element concurrently.`, event: cur.map((c) => `W${c.k}: C[${c.i}][${c.j}]=${C[c.i][c.j]}`).join('  ') })
  }
  frames.push({ done, cur: [], msg: `Finished in ${steps} parallel steps instead of ${n * n} sequential steps (speedup ${((n * n) / steps).toFixed(2)}×). The result matches the sequential product.`, event: 'C complete and verified', level: 'ok' })
  return { frames, A, B, C, work, steps }
}

function Matrix({ M, name, hlRow, hlCol, owner, done, cur }) {
  return (
    <div className="matrix">
      <div className="matrix-name">{name}</div>
      <div className="matrix-grid" style={{ gridTemplateColumns: `repeat(${M.length}, 1fr)` }}>
        {M.flatMap((row, i) => row.map((v, j) => {
          const o = owner ? owner(i, j) : null
          const isCur = cur?.some((c) => c.i === i && c.j === j)
          const hl = hlRow?.includes(i) || hlCol?.includes(j)
          return <div key={`${i}-${j}`} className={'m-cell ' + (hl ? 'hl ' : '') + (isCur ? 'cur ' : '') + (done && !done.has(`${i},${j}`) ? 'pending' : '')}
            style={o != null ? { '--c': color(o) } : undefined}>{done && !done.has(`${i},${j}`) ? '' : v}</div>
        }))}
      </div>
    </div>
  )
}

export function MatMulModule({ mod }) {
  const [n, setN] = useState(6)
  const [p, setP] = useState(4)
  const [dist, setDist] = useState('rows')
  const { frames, A, B, C, work, steps } = useMemo(() => matFrames(n, p, dist), [n, p, dist])
  const pl = usePlayer(frames, [n, p, dist])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Matrix size n" min={2} max={10} value={n} onChange={setN} />
        <NumberInput label="Workers" min={1} max={8} value={p} onChange={setP} />
        <Select label="Work distribution" value={dist} onChange={setDist} options={[['rows', 'Row blocks'], ['cyclic', 'Cyclic rows'], ['cols', 'Column blocks'], ['blocks', '2D blocks']]} />
      </div>
      <Controls player={pl} />
      <div className="matrices">
        <Matrix M={A} name="A" hlRow={f.cur.map((c) => c.i)} />
        <span className="op">×</span>
        <Matrix M={B} name="B" hlCol={f.cur.map((c) => c.j)} />
        <span className="op">=</span>
        <Matrix M={C} name="C" owner={(i, j) => ownerOf(i, j, n, p, dist)} done={f.done} cur={f.cur} />
      </div>
      <div className="stats">
        {work.map((w, k) => <Stat key={k} label={`W${k} elements`} value={w.length} />)}
        <Stat label="Parallel steps" value={steps} tone="ok" />
        <Stat label="Sequential steps" value={n * n} />
      </div>
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>Every element of C = A × B can be computed independently, so matrix multiplication is <i>embarrassingly parallel</i>. In shared memory (Pthreads/OpenMP) each thread computes a <b>block of rows</b> of C reading A and B directly. With MPI, rank 0 <b>scatters</b> row blocks of A, <b>broadcasts</b> B, each rank multiplies, and rank 0 <b>gathers</b> C — the communication is the overhead.</p>}
      concepts={[['Row blocks', 'Worker k computes rows k·n/p … (k+1)·n/p − 1.'], ['Cost', 'O(n³) work, O(n²) data.'], ['Balance', 'Rows have equal cost, so static blocks are fair.'], ['MPI overhead', 'Scatter A + Bcast B + Gather C.']]}
      simulation={sim}
      execution={<>
        <ExecutionPanel program="matmul" initialVariant="openmp" />
        <ExecutionPanel program="mpi_matmul" />
        <h3>Sequential vs parallel matrix multiplication</h3>
        <BenchmarkPanel program="matmul" />
      </>}
      code={<Code>{`#pragma omp parallel num_threads(p)
{
    int k = omp_get_thread_num(), t = omp_get_num_threads();
    int lo = n * k / t, hi = n * (k + 1) / t;          // my row block
    for (int i = lo; i < hi; i++)
        for (int kk = 0; kk < n; kk++)
            for (int j = 0; j < n; j++) C[i][j] += A[i][kk] * B[kk][j];
}`}</Code>}
    />
  )
}
