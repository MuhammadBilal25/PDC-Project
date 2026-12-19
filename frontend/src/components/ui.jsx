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

export function Segmented({ value, onChange, options }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => {
        const [v, l] = Array.isArray(o) ? o : [o, o]
        return <button key={v} role="tab" aria-selected={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>
      })}
    </div>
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
