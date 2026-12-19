import { useState } from 'react'
import { Icon, Segmented, TechTags } from './ui'

const NOTES = {
  sim: 'Step through the algorithm in the browser. Nothing runs on the backend.',
  exec: 'Runs the real C program on the backend and returns its output, measured time and a correctness check.',
  code: 'Key lines of the native implementation.',
}

/**
 * Standard layout for every topic: header with the Simulate / Run / Code switch, a short explanation,
 * then the chosen mode. `mod.initialMode` lets a link open a module straight in Run mode.
 */
export default function ModulePage({ mod, intro, concepts, simulation, execution, code }) {
  const [mode, setMode] = useState(mod.initialMode === 'exec' && execution ? 'exec' : mod.initialMode === 'code' && code ? 'code' : 'sim')
  const options = [['sim', 'Simulate'], ...(execution ? [['exec', 'Run']] : []), ...(code ? [['code', 'Code']] : [])]
  return (
    <article style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <a href="#/modules" className="back-link"><Icon name="back" size={16} />All modules</a>
      <header className="module-head">
        <div style={{ maxWidth: 820 }}>
          <div className="eyebrow">{String(mod.num).padStart(2, '0')} · {mod.group}</div>
          <h1>{mod.title}</h1>
          <p className="lead">{mod.summary}</p>
          <div style={{ marginTop: 8 }}><TechTags tech={mod.tech} /></div>
        </div>
        <Segmented value={mode} onChange={setMode} options={options} label="Mode" />
      </header>
      {(intro || concepts) && (
        <section className="card explain">
          <div className="explain-body">{intro}</div>
          {concepts && (
            <ul className="concepts">
              {concepts.map(([k, v]) => <li key={k}><strong>{k}</strong><span>{v}</span></li>)}
            </ul>
          )}
        </section>
      )}
      <p className="mode-note">{NOTES[mode]}</p>
      <section className="card">
        {mode === 'sim' && simulation}
        {mode === 'exec' && execution}
        {mode === 'code' && code}
      </section>
    </article>
  )
}
