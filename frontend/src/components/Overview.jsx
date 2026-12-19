import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'
import { MODULES } from '../modules'
import { raceTrace, ringToken } from '../sim'
import { useBackend } from './backend'
import { Icon, Segmented, TechTags } from './ui'

const fmt = (v, d = 2) => (v == null || Number.isNaN(Number(v)) ? '–' : Number(v).toFixed(d))
const num = (v) => (typeof v === 'number' ? v.toLocaleString('en-US') : v)

/** Saved runs and benchmarks from the backend (newest first). */
export function useHistory() {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const load = useCallback(() => api.history()
    .then((r) => { setRows(r); setErr('') })
    .catch((e) => { setRows([]); setErr(e.message) }), [])
  useEffect(() => { load() }, [load])
  return { rows, err, load }
}

export function toolchainFacts(health) {
  const tc = health?.toolchain
  if (!tc) return null
  const gcc = tc.gcc?.match(/(\d+\.\d+(\.\d+)?)\s*$/)?.[1] || tc.gcc?.match(/(\d+\.\d+\.\d+)/)?.[1]
  const mpi = tc.mpi?.match(/v?(\d+\.\d+(\.\d+)?)/)?.[1]
  return {
    platform: tc.platform?.replace(/\s*\(.*\)$/, '').replace(/-microsoft-standard-WSL2/i, ' · WSL2'),
    cpus: tc.cpu_count,
    gcc: tc.gcc ? `gcc ${gcc || ''}`.trim() : null,
    openmp: tc.openmp,
    mpi: tc.mpi ? `Open MPI${mpi ? ' ' + mpi : ''}` : null,
  }
}

function Card({ children, style, className = '' }) {
  return <section className={'card ' + className} style={{ minWidth: 0, display: 'flex', flexDirection: 'column', ...style }}>{children}</section>
}

function OpenBtn({ href, label }) {
  return <a href={href} className="btn icon ghost" aria-label={label} title={label}><Icon name="open" size={16} /></a>
}

/* ---------- speedup hero ---------- */
function niceTicks(max) {
  const raw = max / 4
  const pow = 10 ** Math.floor(Math.log10(raw || 1))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) || raw
  const out = []
  for (let v = 0; v <= max; v += step) out.push(v)
  return out
}

function SpeedupCard({ bench, title, loading }) {
  const rows = bench ? bench.summary.rows.filter((r) => r.status === 'ok') : []
  const best = rows.reduce((b, r) => (!b || r.speedup > b.speedup ? r : b), null)
  const [sel, setSel] = useState(null)
  const cur = rows.find((r) => r.workers === sel) || best
  if (!bench || !cur) {
    return (
      <Card style={{ flex: '2 1 600px' }}>
        <div className="label">Speedup · measured</div>
        <div className="empty" style={{ marginTop: 14, flex: 1, justifyContent: 'center' }}>
          {loading ? <span>Loading saved results…</span> : <>
            <b>No benchmark yet</b>
            <span>Run a speedup comparison: the backend times the sequential and parallel versions on this machine.</span>
            <a className="btn primary" href="#/m/performance/run">Open the performance lab</a>
          </>}
        </div>
      </Card>
    )
  }
  const base = bench.summary.baseline_ms
  const scaleMax = Math.max(base, ...rows.map((r) => r.time_ms))
  const params = Object.entries(bench.params || {}).filter(([k]) => k !== 'workers').map(([k, v]) => `${k} = ${num(v)}`).join(' · ')
  const lanes = Math.min(cur.workers, 16)
  return (
    <Card style={{ flex: '2 1 600px' }}>
      <div className="card-head">
        <div>
          <div className="label">Speedup · measured</div>
          <h2>{title(bench.program)} · {bench.variant}</h2>
          <span className="muted small">{params}{params ? ' · ' : ''}saved run #{bench.id}</span>
        </div>
        <div className="segmented accent mono" role="tablist" aria-label="Workers">
          <span className="mono muted small" style={{ padding: '0 8px', alignSelf: 'center' }}>workers</span>
          {rows.map((r) => <button key={r.workers} role="tab" aria-selected={r === cur} className={r === cur ? 'on' : ''} onClick={() => setSel(r.workers)}>{r.workers}</button>)}
        </div>
      </div>
      <div className="row" style={{ gap: 28, alignItems: 'stretch' }}>
        <div style={{ flex: '0 1 244px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <div className="big-num" style={{ fontSize: 76, color: 'var(--accent)' }}>{fmt(cur.speedup)}×</div>
            <div className="soft small" style={{ marginTop: 6 }}>faster than the sequential baseline</div>
          </div>
          <div className="mini-stats">
            <div><span>efficiency</span><b>{fmt(cur.efficiency * 100, 0)}%</b></div>
            <div><span>parallel</span><b>{fmt(cur.time_ms)} ms</b></div>
            <div><span>sequential</span><b>{fmt(base)} ms</b></div>
            <div><span>time saved</span><b>{fmt((1 - cur.time_ms / base) * 100, 0)}%</b></div>
          </div>
        </div>
        <div style={{ flex: '1 1 340px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="lane"><span>seq</span><div className="lane-track"><div className="stripe" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(base / scaleMax) * 100}%`, borderRadius: 4 }} /></div></div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 158 }}>
            {Array.from({ length: lanes }, (_, i) => (
              <div className="lane" key={i}><span>t{i}</span><div className="lane-track"><div className="lane-fill" style={{ width: `${(cur.time_ms / scaleMax) * 100}%` }} /></div></div>
            ))}
            {cur.workers > lanes && <span className="muted small">+ {cur.workers - lanes} more workers</span>}
          </div>
          <div className="lane"><span /><div style={{ flex: 1, position: 'relative', height: 16 }} className="mono muted small">
            {niceTicks(scaleMax).map((v, k, a) => <span key={v} style={{ position: 'absolute', left: `${(v / scaleMax) * 100}%`, fontSize: 10.5 }}>{v}{k === a.length - 1 ? ' ms' : ''}</span>)}
          </div></div>
        </div>
      </div>
    </Card>
  )
}

/* ---------- backend ---------- */
function BackendCard({ health, error, refresh }) {
  const f = toolchainFacts(health)
  return (
    <Card style={{ flex: '1 1 300px', gap: 12 }}>
      <div className="row-between" style={{ marginBottom: 0 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Backend</h2>
        {f && <span className="status-tag" style={{ color: 'var(--ok)' }}>GET /api/health 200</span>}
      </div>
      {error && <div className="callout bad" style={{ margin: 0 }}><b>Offline.</b> {error} Simulations still work. <button className="btn" style={{ marginTop: 8 }} onClick={refresh}>Retry</button></div>}
      {!error && !f && <span className="muted">Checking…</span>}
      {f && (
        <div className="kv">
          <div><span>Platform</span><span>{f.platform}</span></div>
          <div><span>Logical CPUs</span><span>{f.cpus}</span></div>
          <div><span>Compiler</span><span>{f.gcc ? `${f.gcc}${f.openmp ? ' · OpenMP' : ''}` : 'not found'}</span></div>
          <div><span>MPI</span><span>{f.mpi || 'not found'}</span></div>
          <div><span>Limits</span><span>30 s timeout · 64 KB output</span></div>
        </div>
      )}
      {health && (
        <div style={{ marginTop: 'auto', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          {[['native', 'C · Pthreads · OpenMP'], ['mpi', 'Open MPI']].map(([k, label]) => (
            <div key={k} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px' }}>
              <span className="muted small" style={{ display: 'block' }}>{label}</span>
              <span className="mono" style={{ color: health.execution?.[k] ? 'var(--ok)' : 'var(--bad)' }}>{health.execution?.[k] ? 'ready' : 'missing'}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

/* ---------- race teaser ---------- */
export function TraceGrid({ ops, upto = ops.length }) {
  const col = ['var(--c1)', 'var(--c2)']
  return (
    <div className="trace">
      {[0, 1].map((t) => (
        <div className="trace-row" key={t}>
          <span><span style={{ width: 8, height: 8, borderRadius: 2, background: col[t] }} />t{t}</span>
          <div className="trace-grid" style={{ gridTemplateColumns: `repeat(${ops.length}, minmax(0, 1fr))` }}>
            {ops.map((o, k) => {
              if (o.thread !== t) return <div key={k} className="trace-cell" style={{ background: 'var(--empty)' }} />
              if (k >= upto) return <div key={k} className="trace-cell" style={{ border: '1.5px dashed var(--line)', color: 'var(--muted)' }}>{o.short}</div>
              return <div key={k} className="trace-cell" title={`${o.op}${o.lost ? ' (lost update)' : ''}`}
                style={{ background: col[t], color: 'var(--on-c)', boxShadow: o.lost ? '0 0 0 2px var(--surface), 0 0 0 4px var(--text)' : 'none' }}>{o.short}</div>
            })}
          </div>
        </div>
      ))}
      <div className="trace-row">
        <span style={{ color: 'var(--muted)' }}>ctr</span>
        <div className="trace-grid" style={{ gridTemplateColumns: `repeat(${ops.length}, minmax(0, 1fr))` }}>
          {ops.map((o, k) => (
            <span key={k} className="mono center" style={{ fontSize: 12, color: k < upto && o.lost ? 'var(--warn)' : k < upto && o.op === 'write' ? 'var(--text)' : 'var(--line)', fontWeight: o.lost ? 700 : 500 }}>
              {k < upto && o.op === 'write' ? o.counter : '·'}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function RaceCard({ rows }) {
  const [ver, setVer] = useState('unsafe')
  const ops = raceTrace(ver)
  const final = ops.at(-1).counter
  const real = rows?.find((r) => r.kind === 'run' && r.program === 'race' && r.variant === ver && r.status === 'ok' && r.summary?.expected)
  return (
    <Card style={{ flex: '1.3 1 420px', gap: 16 }}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div><div className="label">04 · Synchronization</div><h2>Race condition trace</h2></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Segmented value={ver} onChange={setVer} options={['unsafe', 'mutex']} className="mono" label="Version" />
          <OpenBtn href="#/m/race" label="Open the race conditions module" />
        </div>
      </div>
      <TraceGrid ops={ops} />
      <div className="row-between" style={{ paddingTop: 14, borderTop: '1px solid var(--line2)', marginBottom: 0, alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <span className="big-num" style={{ fontSize: 40, color: final === 4 ? 'var(--accent)' : 'var(--warn)' }}>{final} / 4</span>
          <span className="soft small">{final === 4 ? 'lock, read, add, write: one thread at a time' : '1 update lost at the ringed write'}</span>
        </div>
        <span className="muted small" style={{ maxWidth: 300 }}>
          {real
            ? <>Real run #{real.id}: {num(real.summary.lost)} of {num(real.summary.expected)} updates lost in {fmt(real.time_ms)} ms.</>
            : <a href="#/m/race/run">Run the real program on the backend →</a>}
        </span>
      </div>
    </Card>
  )
}

/* ---------- MPI ring teaser ---------- */
function RingCard() {
  const [hop, setHop] = useState(0)
  const holder = hop % 4
  const v = ringToken(hop)
  const pos = [[50, 11], [89, 50], [50, 89], [11, 50]]
  const text = hop === 0 ? 'Rank 0 holds the token. Each rank adds its rank number and passes it on.'
    : holder === 0 ? `Lap ${hop / 4} complete at rank 0: token = ${v}. Message ${hop} of 12.`
      : `Rank ${holder} received the token and added ${holder}. Message ${hop} of 12.`
  return (
    <Card style={{ flex: '1 1 280px', gap: 14 }}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div><div className="label">12 · Distributed memory</div><h2>MPI ring</h2></div>
        <OpenBtn href="#/m/mpi-ring" label="Open the MPI ring module" />
      </div>
      <div className="ring-box">
        <svg width="196" height="196" viewBox="0 0 196 196" aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
          <circle cx="98" cy="98" r="76" fill="none" strokeWidth="2" strokeDasharray="4 6" style={{ stroke: 'var(--line)' }} />
        </svg>
        {pos.map(([x, y], r) => <div key={r} className={'ring-node' + (r === holder ? ' on' : '')} style={{ left: `${x}%`, top: `${y}%` }}>r{r}</div>)}
        <div style={{ position: 'absolute', inset: 62, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span className="mono muted" style={{ fontSize: 10.5 }}>token</span>
          <span className="mono" style={{ fontSize: 28, color: 'var(--c1)', lineHeight: 1.1 }}>{v}</span>
        </div>
      </div>
      <span aria-live="polite" className="soft small center" style={{ minHeight: 38 }}>{text}</span>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" style={{ flex: 1, background: 'var(--c1)', color: 'var(--on-c)', borderColor: 'var(--c1)', fontWeight: 600 }} disabled={hop >= 12} onClick={() => setHop((h) => Math.min(12, h + 1))}>{hop >= 12 ? '3 laps done' : 'Pass token'}</button>
        <button className="btn icon" aria-label="Reset ring" onClick={() => setHop(0)}><Icon name="reset" size={16} /></button>
      </div>
    </Card>
  )
}

/* ---------- last run ---------- */
function LastRunCard({ run, title, loading }) {
  const s = run && typeof run.summary === 'object' && run.summary ? run.summary : null
  const lines = s ? Object.entries(s).filter(([k]) => k !== 'threads').map(([k, v]) => `${k}: ${typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(4)) : v}`) : []
  if (s?.threads) lines.push(`threads: ${s.threads.length} (busy and idle times per thread)`)
  const ok = run?.status === 'ok' && run?.correct !== false
  return (
    <section className="term" style={{ flex: '1.4 1 420px', minWidth: 0 }}>
      <div className="term-head">
        <span style={{ fontWeight: 600 }}>Last run {run && <span className="mono muted small" style={{ fontWeight: 400 }}>#{run.id} · {run.program} · {run.variant}</span>}</span>
        {run && <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {run.time_ms != null && <span className="mono small soft">{fmt(run.time_ms)} ms</span>}
          <span className="status-tag" style={{ color: ok ? 'var(--ok)' : 'var(--warn)' }}>{run.status !== 'ok' ? run.status : run.correct === false ? 'incorrect' : 'correct'}</span>
        </span>}
      </div>
      {run ? (
        <div className="term-body">
          <div className="muted">$ <span style={{ color: 'var(--text)' }}>{run.program} {run.variant} {Object.entries(run.params || {}).map(([k, v]) => `${k}=${v}`).join(' ')}</span></div>
          <div className="muted">{title(run.program)} · {run.created_at?.replace('T', ' ').slice(0, 16)} UTC</div>
          {typeof run.summary === 'string' && <div style={{ color: 'var(--warn)', whiteSpace: 'pre-wrap' }}>{run.summary}</div>}
          {lines.map((l) => <div key={l} style={{ color: /^lost: [1-9]|correct: false/.test(l) ? 'var(--warn)' : 'var(--text)' }}>{l}</div>)}
        </div>
      ) : (
        <div className="term-body" style={{ whiteSpace: 'normal', color: 'var(--muted)' }}>
          {loading ? 'Loading…' : <>No runs saved yet. Open any module and press <b style={{ color: 'var(--text)' }}>Run on backend</b>, or use <a href="#/m/race/run">New run</a>.</>}
        </div>
      )}
    </section>
  )
}

/* ---------- speedup chart ---------- */
function ChartCard({ bench }) {
  const rows = bench ? bench.summary.rows.filter((r) => r.status === 'ok') : []
  const W = 400, H = 230, L = 40, R = 390, T = 20, B = 200
  const maxY = Math.max(2, ...rows.map((r) => r.workers), ...rows.map((r) => r.speedup))
  const xs = rows.map((_, i) => (rows.length === 1 ? (L + R) / 2 : L + ((R - L) * i) / (rows.length - 1)))
  const y = (v) => B - ((B - T) * v) / maxY
  const path = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${xs[i].toFixed(1)} ${y(v).toFixed(1)}`).join('')
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxY)
  return (
    <Card style={{ flex: '1 1 400px', gap: 12 }}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div><div className="label">16 · Performance</div><h2>Speedup vs workers</h2></div>
        <a className="btn" href="#/m/performance">Open lab</a>
      </div>
      {rows.length === 0 ? <div className="empty">No benchmark saved yet.</div> : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Measured speedup: ${rows.map((r) => `${r.workers} workers ${fmt(r.speedup)}`).join(', ')}; the dashed line is ideal linear speedup.`} style={{ width: '100%', height: 'auto', maxHeight: 300 }}>
            {grid.map((g) => <g key={g}><path d={`M${L} ${y(g)}H${R}`} style={{ stroke: 'var(--line2)' }} /><text x={L - 8} y={y(g) + 3} textAnchor="end" fontSize="10" fontFamily="Geist Mono, monospace" style={{ fill: 'var(--muted)' }}>{fmt(g, g % 1 ? 1 : 0)}</text></g>)}
            {rows.map((r, i) => <text key={r.workers} x={xs[i]} y={H - 10} textAnchor="middle" fontSize="10" fontFamily="Geist Mono, monospace" style={{ fill: 'var(--muted)' }}>{r.workers}</text>)}
            <path d={path(rows.map((r) => r.workers))} fill="none" strokeWidth="2" strokeDasharray="5 5" style={{ stroke: 'var(--muted)' }} />
            <path d={path(rows.map((r) => r.speedup))} fill="none" strokeWidth="2.5" strokeLinejoin="round" style={{ stroke: 'var(--accent)' }} />
            {rows.map((r, i) => <g key={'p' + r.workers}><circle cx={xs[i]} cy={y(r.speedup)} r="4.5" strokeWidth="2.5" style={{ fill: 'var(--surface)', stroke: 'var(--accent)' }} />
              <text x={xs[i]} y={y(r.speedup) - 10} textAnchor="middle" fontSize="11" fontFamily="Geist Mono, monospace" style={{ fill: 'var(--text)' }}>{fmt(r.speedup)}</text></g>)}
          </svg>
          <span className="muted small">Workers on the x axis. The gap to the dashed ideal line is overhead: starting threads, merging and memory bandwidth.</span>
        </>
      )}
    </Card>
  )
}

/* ---------- modules list ---------- */
const TECHS = [['All', null], ['Pthreads', 'Pthreads'], ['OpenMP', 'OpenMP'], ['Open MPI', 'MPI']]
export const techMatch = (m, want) => !want || m.tech.some((t) => t === want || (want === 'MPI' && t === 'Open MPI') || t === 'All')

function ModulesCard() {
  const [tech, setTech] = useState('All')
  const want = TECHS.find(([t]) => t === tech)[1]
  const list = MODULES.filter((m) => techMatch(m, want))
  return (
    <Card style={{ flex: '1.6 1 540px', gap: 14 }}>
      <div className="row-between" style={{ marginBottom: 0 }}>
        <h2 style={{ margin: 0, display: 'flex', alignItems: 'baseline', gap: 8 }}>Modules <span className="mono muted small" style={{ fontWeight: 400 }}>{list.length} of {MODULES.length}</span></h2>
        <div className="chips" role="group" aria-label="Filter by technology">
          {TECHS.map(([t]) => <button key={t} className={'chip-btn' + (tech === t ? ' on' : '')} aria-pressed={tech === t} onClick={() => setTech(t)}>{t}</button>)}
        </div>
      </div>
      <div className="mod-list">
        {list.map((m) => (
          <a key={m.id} href={`#/m/${m.id}`} className="mod-row">
            <span className="n">{String(m.num).padStart(2, '0')}</span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 13.5, lineHeight: 1.3 }}>{m.title}</span>
              <TechTags tech={m.tech} />
            </span>
          </a>
        ))}
      </div>
    </Card>
  )
}

export default function Overview() {
  const { health, error, programs, refresh } = useBackend()
  const { rows } = useHistory()
  const bench = rows?.find((r) => r.kind === 'benchmark' && r.status === 'ok' && r.summary?.rows?.some((x) => x.status === 'ok'))
  const lastRun = rows?.find((r) => r.kind === 'run')
  const title = (id) => programs.find((p) => p.id === id)?.title || id
  const f = toolchainFacts(health)
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Control room</h1>
          <p>{MODULES.length} modules{programs.length ? `, ${programs.length} real C programs` : ''}, and every result below measured on this machine.</p>
        </div>
        {f && (
          <div className="chips mono">
            {f.gcc && <span className="tag" style={{ padding: '5px 10px' }}>{f.gcc}</span>}
            {f.openmp && <span className="tag" style={{ padding: '5px 10px' }}>OpenMP</span>}
            {f.mpi && <span className="tag" style={{ padding: '5px 10px' }}>{f.mpi}</span>}
          </div>
        )}
      </div>
      <div className="row">
        <SpeedupCard bench={bench} title={title} loading={rows === null} />
        <BackendCard health={health} error={error} refresh={refresh} />
      </div>
      <div className="row">
        <RaceCard rows={rows} />
        <RingCard />
        <LastRunCard run={lastRun} title={title} loading={rows === null} />
      </div>
      <div className="row">
        <ChartCard bench={bench} />
        <ModulesCard />
      </div>
    </>
  )
}
