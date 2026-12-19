import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { useBackend } from './backend'
import { BarChart, LineChart } from './Charts'
import ChipView from './ChipView'
import { Callout, NumberInput, Select, Stat } from './ui'

const fmt = (v, d = 2) => (v == null ? '-' : Number(v).toFixed(d))

function useProgram(id) {
  const { programs } = useBackend()
  return programs.find((p) => p.id === id)
}

function defaults(prog, overrides = {}) {
  const o = {}
  prog?.params.forEach((p) => { o[p.name] = overrides[p.name] ?? p.default })
  return o
}

export function EnvironmentNote({ env }) {
  if (!env) return null
  return (
    <p className="muted small">
      Measured on {env.platform}, {env.cpu_count} logical CPUs{env.compiler ? `, ${env.compiler}` : ''}{env.mpi && /[a-z0-9]/i.test(env.mpi) ? `, ${env.mpi}` : ''}.
      Results vary with hardware and system load.
    </p>
  )
}

export function RunResult({ res }) {
  if (!res) return null
  const r = res.result || {}
  const tone = res.status === 'ok' ? (r.correct === false ? 'warn' : 'ok') : res.status === 'timeout' ? 'warn' : 'bad'
  return (
    <div className="run-result">
      {res.status !== 'ok' && <Callout tone={tone === 'bad' ? 'bad' : 'warn'} title={res.status === 'timeout' ? 'Timed out.' : res.status === 'unavailable' ? 'Execution not available.' : 'Execution failed.'}>{res.error}</Callout>}
      {res.status === 'ok' && (
        <div className="stats">
          <Stat label="Measured time" value={`${fmt(r.time_ms, 3)} ms`} />
          <Stat label="Workers" value={r.workers ?? '-'} />
          <Stat label="Correctness" value={r.correct ? 'Correct' : 'Incorrect'} tone={r.correct ? 'ok' : 'bad'} />
          {r.expected != null && <Stat label="Expected / actual" value={`${r.expected} / ${r.actual}`} />}
          {r.lost != null && <Stat label="Lost updates" value={r.lost} tone={r.lost ? 'bad' : 'ok'} />}
          {r.max_inside != null && <Stat label="Max inside at once" value={`${r.max_inside} (limit ${r.permits})`} />}
          {r.full_waits != null && <Stat label="Full / empty waits" value={`${r.full_waits} / ${r.empty_waits}`} />}
          {r.imbalance_pct != null && <Stat label="Load imbalance" value={`${fmt(r.imbalance_pct, 1)}%`} />}
          {r.messages != null && <Stat label="Messages" value={r.messages} />}
        </div>
      )}
      {res.program === 'loadbal' && r.threads && (
        <div style={{ maxWidth: 640, marginBottom: 12 }}>
          <ChipView busy={r.threads.map((t) => t.busy_ms)} scale={r.time_ms} unit=" ms"
            tone={res.variant === 'dynamic' ? 'dynamic' : 'static'}
            title={`Measured · ${res.variant} · tower height = busy share of ${fmt(r.time_ms, 2)} ms`}
            note={r.threads.length > 8 ? `showing 8 of ${r.threads.length} threads` : `${r.threads.length} threads`} />
        </div>
      )}
      {r.threads && (
        <BarChart height={200} labels={r.threads.map((t) => `T${t.id}`)} yTitle="ms" stacked
          datasets={[
            { label: 'Busy (ms)', data: r.threads.map((t) => t.busy_ms), color: 'accent' },
            ...(r.threads[0].idle_ms != null ? [{ label: 'Idle (ms)', data: r.threads.map((t) => t.idle_ms), color: 'faint' }] : []),
          ]} />
      )}
      {res.command && <div className="run-cmd"><span className="muted">$ </span>{res.command}</div>}
      {(res.stdout || res.stderr) && <pre className="terminal">{res.stdout}{res.stderr ? '\n' + res.stderr : ''}</pre>}
      <EnvironmentNote env={res.environment} />
    </div>
  )
}

/** Actual Execution Mode for one whitelisted backend program. */
export function ExecutionPanel({ program, initial = {}, initialVariant, note }) {
  const prog = useProgram(program)
  const { health, error } = useBackend()
  const [variant, setVariant] = useState(initialVariant)
  const [params, setParams] = useState({})
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (prog) { setParams(defaults(prog, initial)); setVariant((v) => v || initialVariant || prog.variants[0]) }
  }, [prog]) // eslint-disable-line

  if (error) return <Callout tone="warn" title="Backend offline.">{error} Simulation Mode still works without it.</Callout>
  if (!prog) return <p className="muted">Loading program catalog…</p>
  const avail = health?.execution?.[prog.kind]

  const run = async () => {
    setBusy(true); setRes(null)
    try { setRes(await api.run(program, variant, params)) } catch (e) { setRes({ status: 'error', error: e.message }) }
    setBusy(false)
  }

  return (
    <div className="exec">
      <div className="exec-head">
        <div><strong>{prog.title}</strong> <span className="tag">{prog.tech}</span></div>
        {!avail && <span className="tag bad">toolchain missing on backend</span>}
      </div>
      {note && <p className="muted small">{note}</p>}
      <div className="form-row">
        {prog.variants.length > 1 && <Select label="Variant" value={variant} onChange={setVariant} options={prog.variants} />}
        {prog.params.map((p) => (
          <NumberInput key={p.name} label={p.label} min={p.min} max={p.max} value={params[p.name] ?? p.default}
            onChange={(v) => setParams((s) => ({ ...s, [p.name]: v }))} hint={`${p.min}–${p.max}`} />
        ))}
        <button className="btn primary run" disabled={busy} onClick={run}>{busy ? 'Running…' : 'Run on backend'}</button>
      </div>
      <RunResult res={res} />
    </div>
  )
}

/** Runs baseline + parallel versions over several worker counts and charts speedup and efficiency. */
export function BenchmarkPanel({ program: fixed, initialVariant }) {
  const { programs, error } = useBackend()
  const candidates = programs.filter((p) => p.baseline)
  const [program, setProgram] = useState(fixed || 'sort')
  const prog = programs.find((p) => p.id === program)
  const parVariants = useMemo(() => prog ? prog.variants.filter((v) => v !== prog.baseline?.variant) : [], [prog])
  const [variant, setVariant] = useState(initialVariant)
  const [params, setParams] = useState({})
  const [workers, setWorkers] = useState('1,2,4,8')
  const [repeats, setRepeats] = useState(3)
  const [out, setOut] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (prog) { setParams(defaults(prog)); setVariant(initialVariant && parVariants.includes(initialVariant) ? initialVariant : parVariants[0]) }
  }, [prog]) // eslint-disable-line

  if (error) return <Callout tone="warn" title="Backend offline.">{error}</Callout>
  if (!prog) return <p className="muted">Loading…</p>

  const wl = workers.split(',').map((x) => parseInt(x.trim(), 10)).filter((x) => x > 0)
  const wParam = prog.params.find((p) => p.name === 'workers')
  const wErr = wl.length === 0 || wl.length > 8 || wl.some((w) => w < wParam.min || w > wParam.max)
    ? `Enter 1–8 comma-separated worker counts between ${wParam.min} and ${wParam.max}` : ''

  const go = async () => {
    setBusy(true); setOut(null)
    try { setOut(await api.benchmark(program, variant, params, wl, repeats)) } catch (e) { setOut({ status: 'error', error: e.message }) }
    setBusy(false)
  }
  const rows = out?.rows?.filter((r) => r.status === 'ok') || []

  return (
    <div className="exec">
      <div className="form-row">
        {!fixed && <Select label="Experiment" value={program} onChange={(v) => { setProgram(v); setOut(null) }} options={candidates.map((p) => [p.id, p.title])} />}
        {parVariants.length > 1 && <Select label="Parallel version" value={variant} onChange={setVariant} options={parVariants} />}
        {prog.params.filter((p) => p.name !== 'workers').map((p) => (
          <NumberInput key={p.name} label={p.label} min={p.min} max={p.max} value={params[p.name] ?? p.default}
            onChange={(v) => setParams((s) => ({ ...s, [p.name]: v }))} />
        ))}
        <label className="field"><span>Worker counts</span>
          <input className={wErr ? 'invalid' : ''} value={workers} onChange={(e) => setWorkers(e.target.value)} />
          {wErr && <small className="error-text">{wErr}</small>}
        </label>
        <NumberInput label="Repeats (median)" min={1} max={5} value={repeats} onChange={setRepeats} />
        <button className="btn primary run" disabled={busy || !!wErr} onClick={go}>{busy ? 'Measuring…' : 'Run comparison'}</button>
      </div>
      {busy && <p className="muted">Running the sequential baseline and each worker count {repeats}× … this can take a while for large inputs.</p>}
      {out && out.status !== 'ok' && <Callout tone="bad" title="Benchmark failed.">{out.error}</Callout>}
      {out?.status === 'ok' && (
        <>
          <table className="table">
            <thead><tr><th>Workers</th><th>Time (ms)</th><th>Speedup</th><th>Efficiency</th><th>Correct</th></tr></thead>
            <tbody>
              <tr className="muted"><td>Baseline ({out.baseline_variant})</td><td>{fmt(out.baseline_ms, 3)}</td><td>1.00</td><td>-</td><td>-</td></tr>
              {out.rows.map((r) => (
                <tr key={r.workers}>
                  <td>{r.workers}</td>
                  {r.status === 'ok'
                    ? <><td>{fmt(r.time_ms, 3)}</td><td>{fmt(r.speedup)}×</td><td>{fmt(r.efficiency * 100, 1)}%</td><td>{r.correct ? '✔' : '✘'}</td></>
                    : <td colSpan={4} className="error-text">{r.status}: {r.error}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="grid2">
            <div className="card flat"><h4>Speedup = T<sub>seq</sub> / T<sub>par</sub></h4>
              <LineChart labels={rows.map((r) => r.workers)} xTitle="Workers" yTitle="Speedup" datasets={[
                { label: 'Measured speedup', data: rows.map((r) => r.speedup), color: 'accent' },
                { label: 'Ideal (linear)', data: rows.map((r) => r.workers), color: 'muted', borderDash: [5, 5] },
              ]} /></div>
            <div className="card flat"><h4>Efficiency = Speedup / Workers</h4>
              <BarChart labels={rows.map((r) => r.workers)} xTitle="Workers" yTitle="Efficiency %" datasets={[
                { label: 'Efficiency %', data: rows.map((r) => +(r.efficiency * 100).toFixed(1)), color: 'c1' },
              ]} /></div>
          </div>
          <div className="card flat"><h4>Execution time</h4>
            <BarChart height={220} labels={['baseline', ...rows.map((r) => `${r.workers} workers`)]} yTitle="ms" datasets={[
              { label: 'Median time (ms)', data: [out.baseline_ms, ...rows.map((r) => r.time_ms)], color: ['muted', ...rows.map(() => 'accent')] },
            ]} /></div>
          <EnvironmentNote env={out.environment} />
        </>
      )}
    </div>
  )
}
