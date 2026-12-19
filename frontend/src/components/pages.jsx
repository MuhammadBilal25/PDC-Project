import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { GROUPS, MODULES } from '../modules'
import { useBackend } from './backend'
import { techMatch, toolchainFacts, useHistory } from './Overview'
import { Icon, Segmented, TechTags } from './ui'

const fmt = (v, d = 2) => (v == null ? '–' : Number(v).toFixed(d))
const num = (v) => (typeof v === 'number' ? v.toLocaleString('en-US') : v)
const TECHS = [['All', null], ['Pthreads', 'Pthreads'], ['OpenMP', 'OpenMP'], ['Open MPI', 'MPI']]

/* ---------- Modules ---------- */
export function ModulesPage({ focus }) {
  const [q, setQ] = useState('')
  const [tech, setTech] = useState('All')
  const input = useRef(null)
  useEffect(() => { if (focus) input.current?.focus() }, [focus])
  const want = TECHS.find(([t]) => t === tech)[1]
  const needle = q.trim().toLowerCase()
  const shown = MODULES.filter((m) => techMatch(m, want) && (!needle || `${m.title} ${m.summary} ${m.tech.join(' ')} ${m.group}`.toLowerCase().includes(needle)))
  const groups = GROUPS.map((g) => ({ g, mods: shown.filter((m) => m.group === g) })).filter((x) => x.mods.length)
  return (
    <>
      <div className="page-head"><div><h1>Modules</h1><p>Every module has a step-by-step simulation and a real C program you can run on the backend.</p></div></div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <label className="search">
          <Icon name="search" size={16} />
          <span className="sr-only">Search modules</span>
          <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search modules, e.g. deadlock or OpenMP" />
        </label>
        <div className="chips" role="group" aria-label="Filter by technology">
          {TECHS.map(([t]) => <button key={t} className={'chip-btn' + (tech === t ? ' on' : '')} style={{ minHeight: 40 }} aria-pressed={tech === t} onClick={() => setTech(t)}>{t}</button>)}
        </div>
      </div>
      {groups.map(({ g, mods }) => (
        <section key={g} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 className="label" style={{ margin: '6px 0 0' }}>{g}</h2>
          <div className="module-grid">
            {mods.map((m) => (
              <a key={m.id} href={`#/m/${m.id}`} className="module-card">
                <span className="top"><span className="num">{String(m.num).padStart(2, '0')}</span><Icon name="open" size={16} /></span>
                <h3>{m.title}</h3>
                <p>{m.summary}</p>
                <span className="tags"><TechTags tech={m.tech} /></span>
              </a>
            ))}
          </div>
        </section>
      ))}
      {groups.length === 0 && (
        <div className="empty"><b>No modules match</b><button className="btn" onClick={() => { setQ(''); setTech('All') }}>Clear filters</button></div>
      )}
    </>
  )
}

/* ---------- History ---------- */
function resultText(r) {
  if (r.status !== 'ok') return typeof r.summary === 'string' ? r.summary.split('\n')[0] : r.status
  const s = r.summary || {}
  if (r.kind === 'benchmark') {
    const best = (s.rows || []).filter((x) => x.speedup).reduce((b, x) => (!b || x.speedup > b.speedup ? x : b), null)
    return best ? `best ${fmt(best.speedup)}× at ${best.workers} workers` : '–'
  }
  if (s.lost != null) return `${num(s.lost)} of ${num(s.expected)} updates lost`
  if (s.imbalance_pct != null) return `imbalance ${fmt(s.imbalance_pct, 1)}%`
  if (s.token != null) return `token ${s.token}`
  if (s.messages != null) return `${s.messages} messages`
  if (s.max_inside != null) return `max ${s.max_inside} inside (limit ${s.permits})`
  if (s.full_waits != null) return `${num(s.full_waits)} full / ${num(s.empty_waits)} empty waits`
  return ''
}

export function HistoryPage() {
  const { rows, err, load } = useHistory()
  const [kind, setKind] = useState('all')
  const list = (rows || []).filter((r) => kind === 'all' || r.kind === kind)
  const clear = async () => {
    if (!window.confirm('Delete every saved run and benchmark? This cannot be undone.')) return
    await api.clearHistory(); load()
  }
  return (
    <>
      <div className="page-head">
        <div><h1>History</h1><p>Every run and benchmark is saved to SQLite on the backend, with its inputs, timing and environment.</p></div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Segmented value={kind} onChange={setKind} options={[['all', 'All'], ['run', 'Runs'], ['benchmark', 'Benchmarks']]} label="Filter" />
          <button className="btn" onClick={load}>Refresh</button>
          <button className="btn" onClick={clear} disabled={!rows?.length}>Clear history</button>
        </div>
      </div>
      {err && <div className="callout bad">{err}</div>}
      {rows === null && <p className="muted">Loading…</p>}
      {rows && list.length === 0 && !err && <div className="empty"><b>Nothing saved yet</b><span>Run a program in any module and it will appear here.</span></div>}
      {list.length > 0 && (
        <div className="table-wrap">
          <table className="table" style={{ margin: 0, background: 'var(--surface)' }}>
            <thead><tr><th style={{ width: '5%' }}>#</th><th style={{ width: '13%' }}>When (UTC)</th><th style={{ width: '9%' }}>Type</th><th style={{ width: '20%' }}>Program</th><th style={{ width: '15%' }}>Params</th><th className="num" style={{ width: '10%' }}>Time (ms)</th><th style={{ width: '28%' }}>Result</th></tr></thead>
            <tbody>
              {list.map((r) => {
                const ok = r.status === 'ok' && r.correct !== false
                return (
                  <tr key={r.id}>
                    <td className="mono muted">{r.id}</td>
                    <td className="mono small">{r.created_at.replace('T', ' ').slice(0, 16)}</td>
                    <td><span className={'tag' + (r.kind === 'benchmark' ? ' t-all' : '')}>{r.kind}</span></td>
                    <td><span className="mono">{r.program}</span> <span className="muted">· {r.variant}</span></td>
                    <td className="mono small muted">{Object.entries(r.params || {}).map(([k, v]) => `${k}=${v}`).join(' ')}</td>
                    <td className="num">{r.time_ms != null ? fmt(r.time_ms, 3) : '–'}</td>
                    <td><span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="status-tag" style={{ color: ok ? 'var(--ok)' : 'var(--warn)' }}>{r.status !== 'ok' ? r.status : r.correct === false ? 'incorrect' : 'correct'}</span>
                      <span className="small">{resultText(r)}</span>
                    </span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

/* ---------- About ---------- */
const DEFAULTS = { iters: 1000000, workers: 4 }

function headline(ver, runs) {
  const r = runs[ver]
  if (!r) return 'What happens when 4 threads share one counter?'
  if (ver === 'unsafe') return r.lost > 0 ? `${num(r.lost)} updates vanished.` : 'No update was lost this time. Run it again.'
  if (r.lost > 0) return `${num(r.lost)} updates lost.`
  if (ver === 'mutex') return runs.unsafe ? `Nothing lost. The lock costs ${fmt(r.time_ms / runs.unsafe.time_ms, 1)}× the time.` : 'Nothing lost: the mutex made every update count.'
  return runs.mutex ? `Nothing lost, and ${fmt(runs.mutex.time_ms / r.time_ms, 1)}× faster than the mutex.` : 'Nothing lost: atomic_fetch_add is one hardware step.'
}

const SUB = {
  unsafe: 'Threads add to one counter with no lock. When two of them read the same value, one increment overwrites the other.',
  mutex: 'pthread_mutex_lock makes every increment wait its turn.',
  atomic: 'atomic_fetch_add does the read, add and write as one hardware step.',
}

export function AboutPage() {
  const { health, error } = useBackend()
  const { rows } = useHistory()
  const [ver, setVer] = useState('unsafe')
  const [fresh, setFresh] = useState({})
  const [busy, setBusy] = useState(false)
  const [runErr, setRunErr] = useState('')
  const saved = {}
  for (const v of ['unsafe', 'mutex', 'atomic']) {
    const r = rows?.find((x) => x.kind === 'run' && x.program === 'race' && x.variant === v && x.status === 'ok' && x.summary?.expected != null)
    if (r) saved[v] = { ...r.summary, time_ms: r.time_ms, id: r.id }
  }
  const runs = { ...saved, ...fresh }
  const r = runs[ver]
  const canRun = health?.execution?.native && !error
  const run = async () => {
    setBusy(true); setRunErr('')
    try {
      const res = await api.run('race', ver, DEFAULTS)
      if (res.status === 'ok') setFresh((f) => ({ ...f, [ver]: { ...res.result, id: res.id } }))
      else setRunErr(res.error || res.status)
    } catch (e) { setRunErr(e.message) }
    setBusy(false)
  }
  const f = toolchainFacts(health)
  const stack = [
    ['Frontend', 'React · Vite · Chart.js'], ['Backend', 'FastAPI · SQLite'], ['Shared memory', 'Pthreads · OpenMP'],
    ['Distributed', f?.mpi || 'Open MPI'], ['Compiler', f?.gcc ? `${f.gcc}${f.platform ? ' on ' + f.platform : ''}` : 'gcc'],
  ]
  return (
    <>
      <section className="card" style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'center' }}>
        <div style={{ flex: '1.2 1 460px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="row-between" style={{ marginBottom: 0 }}>
            <span className="label">race.c · {r ? `${r.workers} threads × ${num(r.expected / r.workers)}` : '4 threads × 1,000,000'}</span>
            <Segmented value={ver} onChange={setVer} options={['unsafe', 'mutex', 'atomic']} className="mono" label="Version" />
          </div>
          <h1 className="about-head" aria-live="polite">{headline(ver, runs)}</h1>
          {r ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="row-between muted small" style={{ marginBottom: 0 }}><span>arrived</span><span>expected {num(r.expected)}</span></div>
              <div className="meter"><div style={{ width: `${(r.actual / r.expected) * 100}%`, background: r.lost ? 'var(--warn)' : 'var(--accent)' }} /></div>
              <span className="mono" style={{ fontSize: 26 }}>{num(r.actual)}</span>
            </div>
          ) : <p className="soft" style={{ margin: 0 }}>Run the real program on the backend to fill this in with numbers measured on this machine.</p>}
          <p className="soft" style={{ margin: 0 }}>{SUB[ver]}</p>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button className="btn primary" onClick={run} disabled={!canRun || busy}>{busy ? 'Running…' : `Run ${ver} on backend`}</button>
            {!canRun && <span className="muted small">{error ? 'Backend offline.' : 'The backend needs gcc to run this.'}</span>}
            {runErr && <span className="error-text">{runErr}</span>}
          </div>
        </div>
        <div style={{ flex: '1 1 300px', minWidth: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          {[
            ['lost', r ? num(r.lost) : '–', r && r.lost ? 'var(--warn)' : r ? 'var(--ok)' : undefined],
            ['time', r ? `${fmt(r.time_ms)} ms` : '–'],
            ['correct', r ? (r.correct ? 'yes' : 'no') : '–', r ? (r.correct ? 'var(--ok)' : 'var(--warn)') : undefined],
            ['saved run', r?.id ? `#${r.id}` : '–'],
          ].map(([k, v, c]) => (
            <div key={k} style={{ border: '1px solid var(--line)', borderRadius: 14, padding: '14px 16px' }}>
              <span className="muted small" style={{ display: 'block' }}>{k}</span>
              <span className="mono" style={{ fontSize: 22, color: c }}>{v}</span>
            </div>
          ))}
        </div>
      </section>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 16 }}>
        <section className="card"><div className="label">What it is</div><h2 style={{ margin: '8px 0' }}>An online parallel algorithm simulator</h2>
          <p className="soft" style={{ margin: 0 }}>{MODULES.length} modules on threads, synchronization, OpenMP and MPI. Simulate mode animates each algorithm in the browser; Run mode executes the real C program on the backend and reports its output, time and correctness.</p></section>
        <section className="card"><div className="label">Built with</div>
          <div className="kv" style={{ marginTop: 6 }}>{stack.map(([k, v]) => <div key={k}><span>{k}</span><span>{v}</span></div>)}</div></section>
        <section className="card"><div className="label">Safety limits</div>
          <ul className="soft" style={{ margin: '10px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>Only whitelisted programs and variants run</li><li>Integer inputs are range-checked</li><li>30 s timeout, 6 s for the deadlock demo</li>
            <li>Output capped at 64 KB, one job at a time</li><li>MPI runs as processes on one machine</li>
          </ul></section>
        <section className="card"><div className="label">Course</div><h2 style={{ margin: '8px 0' }}>Parallel and Distributed Computing</h2>
          <p className="soft" style={{ margin: 0 }}>BSCS semester project. Every measured number in this app comes from the machine running the backend, so results change with hardware and load.</p></section>
      </div>
    </>
  )
}
