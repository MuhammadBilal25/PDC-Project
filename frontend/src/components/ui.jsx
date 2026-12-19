import { useEffect, useState } from 'react'
import { color } from '../sim'

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  )
}

export function NumberInput({ label, value, onChange, min, max, step = 1, hint }) {
  const [text, setText] = useState(String(value))
  const [err, setErr] = useState('')
  // keep in sync when the parent changes the value (e.g. a preset button)
  useEffect(() => { if (Number(text) !== value) { setText(String(value)); setErr('') } }, [value]) // eslint-disable-line
  const commit = (t) => {
    setText(t)
    const v = Number(t)
    if (t.trim() === '' || !Number.isFinite(v) || v < min || v > max || (step === 1 && !Number.isInteger(v))) {
      setErr(`Enter ${step === 1 ? 'a whole number' : 'a number'} from ${min} to ${max}`)
    } else { setErr(''); onChange(v) }
  }
  return (
    <Field label={label} hint={err ? undefined : hint}>
      <input className={err ? 'invalid' : ''} type="number" min={min} max={max} step={step}
        value={text} onChange={(e) => commit(e.target.value)} />
      {err && <small className="error-text">{err}</small>}
    </Field>
  )
}

export function Select({ label, value, onChange, options }) {
  return (
    <Field label={label}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o, o]
          return <option key={v} value={v}>{l}</option>
        })}
      </select>
    </Field>
  )
}

export function Segmented({ value, onChange, options, className = '', label }) {
  return (
    <div className={'segmented ' + className} role="tablist" aria-label={label}>
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o]
        return <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      })}
    </div>
  )
}

const TECH = { Pthreads: 't-pthreads', OpenMP: 't-openmp', MPI: 't-mpi', 'Open MPI': 't-mpi', All: 't-all' }
export function TechTags({ tech = [] }) {
  return <span>{tech.map((t) => <span key={t} className={'tag ' + (TECH[t] || '')}>{t}</span>)}</span>
}

export function Icon({ name, size = 18 }) {
  const P = {
    overview: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
    modules: <><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></>,
    speedup: <path d="M3 21h18M6 17v-5M11 17V6M16 17v-8M21 17V4" />,
    history: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    about: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
    plus: <path d="M12 5v14M5 12h14" />,
    back: <path d="M19 12H5M11 6l-6 6 6 6" />,
    open: <path d="M7 17L17 7M9 7h8v8" />,
    reset: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
    terminal: <><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M7 9l3 3-3 3M13 15h4" /></>,
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>
  )
}

export function Stat({ label, value, tone }) {
  return (
    <div className={'stat ' + (tone || '')}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}

export function Worker({ id, label, state, children }) {
  return (
    <div className={'worker ' + (state || '')} style={{ '--c': color(id) }}>
      <div className="worker-head"><span className="dot" />{label ?? `W${id}`}{state && <span className="state">{state}</span>}</div>
      {children}
    </div>
  )
}

/** Horizontal timeline per worker: segments [{worker, start, end, label, kind}] */
export function Gantt({ rows, segments, total, cursor, unit = '' }) {
  const T = total || Math.max(1, ...segments.map((s) => s.end))
  return (
    <div className="gantt">
      {rows.map((r, w) => (
        <div className="gantt-row" key={w}>
          <div className="gantt-label">{r}</div>
          <div className="gantt-track">
            {segments.filter((s) => s.worker === w).map((s, k) => (
              <div key={k} className={'gantt-seg ' + (s.kind || '')} title={`${s.label ?? ''} ${s.start}-${s.end}${unit}`}
                style={{ left: `${(s.start / T) * 100}%`, width: `${((s.end - s.start) / T) * 100}%`, '--c': s.color || color(s.colorIdx ?? w),
                  opacity: cursor != null && s.start >= cursor ? 0.18 : 1 }}>
                {(s.end - s.start) / T > 0.04 && s.label}
              </div>
            ))}
            {cursor != null && <div className="gantt-cursor" style={{ left: `${Math.min(100, (cursor / T) * 100)}%` }} />}
          </div>
        </div>
      ))}
    </div>
  )
}

export function Code({ children }) {
  return <pre className="code">{children}</pre>
}

export function Callout({ tone = 'info', title, children }) {
  return <div className={'callout ' + tone}>{title && <strong>{title}</strong>} {children}</div>
}
