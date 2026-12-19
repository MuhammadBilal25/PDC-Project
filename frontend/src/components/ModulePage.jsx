import { useState } from 'react'
import { Segmented } from './ui'

/**
 * Standard layout for every topic: explanation, then Simulation Mode / Actual Execution Mode tabs.
 */
export default function ModulePage({ mod, intro, concepts, simulation, execution, code }) {
  const [mode, setMode] = useState('sim')
  return (
    <article className="module">
      <header className="module-head">
        <div className="eyebrow">Module {mod.num} · {mod.group}</div>
        <h1>{mod.title}</h1>
        <p className="lead">{mod.summary}</p>
      </header>
      <section className="card explain">
        <div className="explain-body">{intro}</div>
        {concepts && (
          <ul className="concepts">
            {concepts.map(([k, v]) => <li key={k}><strong>{k}</strong><span>{v}</span></li>)}
          </ul>
        )}
      </section>
      <div className="mode-bar">
        <Segmented value={mode} onChange={setMode} options={[['sim', 'Simulation Mode'], ['exec', 'Actual Execution Mode'], ...(code ? [['code', 'Code']] : [])]} />
        <span className="muted small">
          {mode === 'sim' ? 'Controlled, step-by-step animation of the algorithm.'
            : mode === 'exec' ? 'Runs the predefined C/C++ program on the backend and returns real output and timing.'
              : 'Key lines of the native implementation.'}
        </span>
      </div>
      <section className="card">
        {mode === 'sim' && simulation}
        {mode === 'exec' && (execution || <p className="muted">This topic is simulation-only.</p>)}
        {mode === 'code' && code}
      </section>
    </article>
  )
}
