import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { LineChart } from '../components/Charts'
import { BenchmarkPanel, ExecutionPanel } from '../components/Execution'
import ModulePage from '../components/ModulePage'
import { Controls, Narration, usePlayer } from '../components/Player'
import { Callout, NumberInput, Stat } from '../components/ui'
import { amdahl, color } from '../sim'

/* ---------------- Module 16: Performance analysis ---------------- */

export function PerformanceModule({ mod }) {
  const [serial, setSerial] = useState(10)
  const [overhead, setOverhead] = useState(1)
  const [maxP, setMaxP] = useState(32)
  const ps = Array.from({ length: maxP }, (_, i) => i + 1)
  const s = serial / 100, o = overhead / 1000
  const sp = ps.map((p) => amdahl(s, p, o))
  const ideal = ps.map((p) => amdahl(s, p, 0))
  const best = sp.reduce((b, v, i) => (v > sp[b] ? i : b), 0)
  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Serial fraction (%)" min={0} max={100} value={serial} onChange={setSerial} hint="part that cannot be parallelized" />
        <NumberInput label="Overhead per extra worker (‰ of T₁)" min={0} max={50} value={overhead} onChange={setOverhead} hint="thread start, sync, communication" />
        <NumberInput label="Max workers" min={2} max={128} value={maxP} onChange={setMaxP} />
      </div>
      <div className="stats">
        <Stat label="Amdahl limit (∞ workers)" value={s > 0 ? `${(1 / s).toFixed(1)}×` : '∞'} />
        <Stat label="Best worker count (with overhead)" value={best + 1} tone="ok" />
        <Stat label="Best speedup" value={`${sp[best].toFixed(2)}×`} />
        <Stat label={`Efficiency at ${maxP} workers`} value={`${((sp[maxP - 1] / maxP) * 100).toFixed(0)}%`} tone={sp[maxP - 1] / maxP < 0.5 ? 'bad' : ''} />
      </div>
      <div className="grid2">
        <div className="card flat"><h4>Speedup vs workers</h4>
          <LineChart labels={ps} xTitle="Workers (p)" yTitle="Speedup" datasets={[
            { label: 'Linear (ideal)', data: ps, color: '#cbd5e1', borderDash: [4, 4], pointRadius: 0 },
            { label: "Amdahl's law", data: ideal, color: '#0891b2', pointRadius: 0 },
            { label: 'Amdahl + overhead', data: sp, color: '#4f46e5', pointRadius: 0 },
          ]} /></div>
        <div className="card flat"><h4>Efficiency vs workers</h4>
          <LineChart labels={ps} xTitle="Workers (p)" yTitle="Efficiency %" datasets={[
            { label: 'Efficiency %', data: sp.map((v, i) => +((v / (i + 1)) * 100).toFixed(1)), color: '#16a34a', pointRadius: 0, fill: true, backgroundColor: 'rgba(22,163,74,.08)' },
          ]} /></div>
      </div>
      <Callout title="Why more workers is not always faster:">the serial part does not shrink (Amdahl's law), while overheads — creating threads, synchronization, communication, memory bandwidth contention, false sharing — grow with the number of workers. Beyond the best point the curve turns down. Also, using more threads than CPU cores only adds context switching.</Callout>
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<>
        <p>Performance is judged with <b>measured</b> times on the same input, hardware and compiler settings:</p>
        <div className="formulas">
          <div><b>Speedup</b> S(p) = T<sub>sequential</sub> / T<sub>parallel</sub>(p)</div>
          <div><b>Efficiency</b> E(p) = S(p) / p</div>
          <div><b>Amdahl</b> S(p) ≤ 1 / (f + (1 − f)/p)</div>
        </div>
        <p>A parallel result only counts if it is <b>correct</b> — it must match the sequential result.</p>
      </>}
      concepts={[['Execution time', 'Wall-clock time of the measured region.'], ['Speedup', 'How many times faster than sequential.'], ['Efficiency', 'How well each worker is used (100% = ideal).'], ['Utilization / load', 'Busy vs idle time per worker.'], ['Correctness', 'Parallel output equals the sequential output.']]}
      simulation={sim}
      execution={<>
        <p>Choose an experiment. The backend runs the sequential baseline and the parallel version for every worker count (median of the repeats) and computes speedup and efficiency from the <b>measured</b> times.</p>
        <BenchmarkPanel />
        <h3>Experiment history (SQLite)</h3>
        <History />
      </>}
    />
  )
}

export function History() {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const load = () => api.history().then(setRows).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])
  if (err) return <Callout tone="warn">{err}</Callout>
  if (!rows) return <p className="muted">Loading…</p>
  return (
    <div>
      <div className="row-between">
        <span className="muted small">{rows.length} saved experiment(s)</span>
        <span>
          <button className="btn" onClick={load}>Refresh</button>{' '}
          <button className="btn" onClick={async () => { if (confirm('Delete all saved experiments?')) { await api.clearHistory(); load() } }}>Clear</button>
        </span>
      </div>
      {rows.length === 0 ? <p className="muted">No experiments yet. Run something in Actual Execution Mode.</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>#</th><th>When (UTC)</th><th>Type</th><th>Program</th><th>Variant</th><th>Params</th><th>Status</th><th>Time (ms)</th><th>Workers</th><th>Correct</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td><td className="mono small">{r.created_at.replace('T', ' ').slice(0, 19)}</td><td>{r.kind}</td><td>{r.program}</td><td>{r.variant}</td>
                  <td className="mono small">{Object.entries(r.params || {}).map(([k, v]) => `${k}=${v}`).join(' ')}</td>
                  <td><span className={'tag ' + (r.status === 'ok' ? 'ok' : 'bad')}>{r.status}</span></td>
                  <td>{r.time_ms != null ? r.time_ms.toFixed(3) : '-'}</td><td>{r.workers ?? '-'}</td>
                  <td>{r.correct == null ? '-' : r.correct ? '✔' : '✘'}</td>
                  <td className="small">{r.kind === 'benchmark' && r.summary?.rows ? r.summary.rows.filter((x) => x.speedup).map((x) => `p=${x.workers}: ${x.speedup.toFixed(2)}×`).join(', ') : typeof r.summary === 'string' ? r.summary.slice(0, 80) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/* ---------------- Optional: GPU / CUDA ---------------- */

export function cudaFrames(n, tpb) {
  const blocksN = Math.ceil(n / tpb)
  const fr = [
    { b: -1, msg: `Kernel launch add<<<${blocksN}, ${tpb}>>>: a grid of ${blocksN} block(s), each with ${tpb} threads = ${blocksN * tpb} GPU threads for ${n} elements.`, event: 'cudaMemcpy host → device (a, b)' },
  ]
  for (let b = 0; b < blocksN; b++) {
    const lo = b * tpb
    fr.push({ b, msg: `Block ${b} is scheduled on a streaming multiprocessor. Thread t computes i = blockIdx.x × blockDim.x + threadIdx.x = ${b}×${tpb} + t, i.e. elements ${lo}…${Math.min(n, lo + tpb) - 1}.` + (lo + tpb > n ? ` ${lo + tpb - n} thread(s) fail the guard i < n and do nothing.` : ''), event: `block ${b}: c[${lo}..${Math.min(n, lo + tpb) - 1}] = a + b` })
  }
  fr.push({ b: blocksN, msg: 'All blocks finished. The result is copied back to the host and checked.', event: 'cudaMemcpy device → host (c)', level: 'ok' })
  return { fr, blocksN }
}

export function CudaModule({ mod }) {
  const [n, setN] = useState(20)
  const [tpb, setTpb] = useState(8)
  const { fr, blocksN } = useMemo(() => cudaFrames(n, tpb), [n, tpb])
  const pl = usePlayer(fr, [n, tpb])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Vector length n" min={1} max={64} value={n} onChange={setN} />
        <NumberInput label="Threads per block" min={1} max={32} value={tpb} onChange={setTpb} />
      </div>
      <Controls player={pl} />
      <div className="cuda-grid">
        {Array.from({ length: blocksN }, (_, b) => (
          <div key={b} className={'cuda-block ' + (f.b === b ? 'active' : f.b > b ? 'done' : '')} style={{ '--c': color(b) }}>
            <div className="small">blockIdx.x = {b}</div>
            <div className="cuda-threads">
              {Array.from({ length: tpb }, (_, t) => {
                const i = b * tpb + t
                return <div key={t} className={'cuda-thread ' + (i >= n ? 'idle' : '')} title={`threadIdx.x=${t}, i=${i}`}>{i < n ? i : '×'}</div>
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="stats"><Stat label="Blocks" value={blocksN} /><Stat label="Threads launched" value={blocksN * tpb} /><Stat label="Idle threads" value={blocksN * tpb - n} /></div>
      <Narration frames={fr} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>GPUs run thousands of lightweight threads. A CUDA <b>kernel</b> is launched over a <b>grid</b> of <b>blocks</b>; each block has up to 1024 threads. Every thread computes its global index from <code>blockIdx</code>, <code>blockDim</code> and <code>threadIdx</code> and processes one element. <i>This is an optional extension: real execution needs an NVIDIA GPU and the CUDA toolkit on the backend.</i></p>}
      concepts={[['Grid', 'All blocks of one kernel launch.'], ['Block', 'Group of threads sharing fast on-chip memory.'], ['Global index', 'i = blockIdx.x · blockDim.x + threadIdx.x'], ['Guard', 'if (i < n) — the last block may be partly idle.']]}
      simulation={sim}
      execution={<ExecutionPanel program="vector_add" />}
    />
  )
}

