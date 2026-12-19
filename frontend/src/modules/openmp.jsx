import { useMemo, useState } from 'react'
import { BenchmarkPanel, ExecutionPanel } from '../components/Execution'
import ModulePage from '../components/ModulePage'
import { Controls, Narration, usePlayer } from '../components/Player'
import { Code, Gantt, NumberInput, Segmented, Select, Stat } from '../components/ui'
import { color, schedule } from '../sim'

const costFns = {
  uniform: () => 3,
  increasing: (i, n) => 1 + Math.round((6 * i) / n),
  random: (i) => 1 + ((i * 7919) % 6),
}

export function ompFrames(n, p, sched, chunk, costKind) {
  const costs = Array.from({ length: n }, (_, i) => costFns[costKind](i, n))
  const policy = sched === 'static' ? (chunk > 0 ? 'cyclic' : 'static') : sched
  const res = schedule(costs, p, policy, sched === 'guided' ? Math.max(1, chunk) : chunk || 1)
  const owner = Array(n).fill(-1)
  res.segments.forEach((s) => { owner[s.task] = s.worker })
  const frames = [
    { t: 0, msg: '#pragma omp parallel: the master thread forks a team of threads.', event: `fork: team of ${p} threads` },
    { t: 0, msg: `#pragma omp for schedule(${sched}${chunk ? ', ' + chunk : ''}): the ${n} loop iterations are divided among the team.`, event: `work-sharing loop, ${n} iterations` },
  ]
  const T = res.makespan
  const step = Math.max(1, Math.ceil(T / 20))
  for (let t = step; t < T + step; t += step) {
    const tt = Math.min(t, T)
    const done = res.segments.filter((s) => s.end <= tt).length
    frames.push({ t: tt, msg: `t=${tt}: ${done}/${n} iterations complete.`, event: null })
  }
  const idle = res.finish.map((f) => T - f)
  frames.push({ t: T, end: true, msg: `Implicit barrier at the end of the loop: threads wait for the slowest (finish ${T}). Total idle = ${idle.reduce((a, b) => a + b, 0)} time units. The reduction then combines each thread's private partial sum.`, event: 'barrier + reduction(+:sum) -> join' })
  return { frames, res, owner, costs, idle }
}

export function OpenMPModule({ mod }) {
  const [n, setN] = useState(24)
  const [p, setP] = useState(4)
  const [sched, setSched] = useState('static')
  const [chunk, setChunk] = useState(0)
  const [cost, setCost] = useState('increasing')
  const { frames, res, owner, costs, idle } = useMemo(() => ompFrames(n, p, sched, chunk, cost), [n, p, sched, chunk, cost])
  const pl = usePlayer(frames, [n, p, sched, chunk, cost])
  const f = pl.frame
  const partials = Array.from({ length: p }, (_, w) => res.segments.filter((s) => s.worker === w).reduce((a, s) => a + s.task, 0))
  const sim = (
    <>
      <div className="form-row">
        <div className="field"><span>schedule(...)</span><Segmented value={sched} onChange={setSched} options={['static', 'dynamic', 'guided']} /></div>
        <NumberInput label="Chunk size (0 = default)" min={0} max={8} value={chunk} onChange={setChunk} />
        <NumberInput label="Iterations" min={4} max={64} value={n} onChange={setN} />
        <NumberInput label="Threads" min={1} max={8} value={p} onChange={setP} />
        <Select label="Iteration cost" value={cost} onChange={setCost} options={[['uniform', 'Uniform'], ['increasing', 'Increasing with i'], ['random', 'Irregular']]} />
      </div>
      <Controls player={pl} />
      <Code>{`#pragma omp parallel for num_threads(${p}) schedule(${sched}${chunk ? ', ' + chunk : ''}) reduction(+:sum)
for (int i = 0; i < ${n}; i++)
    sum += work(i);      // cost of iteration i varies: ${cost}`}</Code>
      <h4>Iteration → thread assignment</h4>
      <div className="iter-grid">
        {costs.map((c, i) => {
          const seg = res.segments.find((s) => s.task === i)
          const state = f.t >= seg.end ? 'done' : f.t > seg.start ? 'running' : 'pending'
          return <div key={i} className={'iter ' + state} style={{ '--c': color(owner[i]) }} title={`i=${i}, cost ${c}, thread ${owner[i]}`}><small>{i}</small><span style={{ height: `${c * 12}%` }} /></div>
        })}
      </div>
      <h4>Thread timeline</h4>
      <Gantt rows={Array.from({ length: p }, (_, w) => `thread ${w}`)} cursor={f.t} total={res.makespan}
        segments={res.segments.map((s) => ({ ...s, label: s.task }))} />
      <div className="stats">
        <Stat label="Loop finishes at" value={res.makespan} />
        <Stat label="Sequential time" value={costs.reduce((a, b) => a + b, 0)} />
        <Stat label="Speedup" value={`${(costs.reduce((a, b) => a + b, 0) / res.makespan).toFixed(2)}×`} tone="ok" />
        <Stat label="Idle time (all threads)" value={idle.reduce((a, b) => a + b, 0)} tone={idle.some((x) => x > 2) ? 'bad' : 'ok'} />
      </div>
      {f.end && (
        <div className="reduction">
          <h4>reduction(+:sum)</h4>
          <div className="cells">{partials.map((v, w) => <div key={w} className="cell filled wide" style={{ '--c': color(w) }}>T{w}: {v}</div>)}<div className="cell result">Σ = {partials.reduce((a, b) => a + b, 0)}</div></div>
          <small className="muted">Each thread kept a private copy of sum (here: sum of its indices); OpenMP adds them at the end, so no race occurs.</small>
        </div>
      )}
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p><b>OpenMP</b> adds shared-memory parallelism to C/C++ with compiler directives. A <code>parallel</code> region forks a team of threads; a <code>for</code> work-sharing construct divides loop iterations among them; a <code>reduction</code> clause gives each thread a private accumulator and combines them safely; the <code>schedule</code> clause controls how iterations are assigned.</p>}
      concepts={[['static', 'Iterations split into equal blocks (or round-robin chunks) up front. Lowest overhead.'], ['dynamic', 'Threads grab the next chunk when they finish. Balances irregular work.'], ['guided', 'Like dynamic, but chunks start large and shrink.'], ['reduction', 'Private partial results combined at the end.']]}
      simulation={sim}
      execution={<>
        <ExecutionPanel program="omp" initialVariant="static" note="Iteration cost grows with i, so static scheduling leaves the early threads idle. Try dynamic or guided with the same input." />
        <h3>Sequential loop vs OpenMP loop</h3>
        <BenchmarkPanel program="omp" initialVariant="dynamic" />
      </>}
    />
  )
}
