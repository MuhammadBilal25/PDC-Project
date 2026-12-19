import { useEffect, useRef, useState } from 'react'

/** Step-through controller for a list of simulation frames. */
export function usePlayer(frames, deps = []) {
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const timer = useRef(null)
  const n = frames.length

  // reset when the simulation input changes
  useEffect(() => { setI(0); setPlaying(false) }, deps) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing) return
    if (i >= n - 1) { setPlaying(false); return }
    timer.current = setTimeout(() => setI((x) => Math.min(n - 1, x + 1)), 700 / speed)
    return () => clearTimeout(timer.current)
  }, [playing, i, n, speed])

  return {
    i, frame: frames[Math.min(i, n - 1)], n, playing, speed,
    setSpeed, play: () => { if (i >= n - 1) setI(0); setPlaying(true) }, pause: () => setPlaying(false),
    step: (d) => { setPlaying(false); setI((x) => Math.max(0, Math.min(n - 1, x + d))) },
    seek: (x) => { setPlaying(false); setI(x) }, reset: () => { setPlaying(false); setI(0) },
  }
}

const Ico = ({ d, fill }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'}
    strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
)

export function Controls({ player }) {
  const { i, n, playing, speed } = player
  return (
    <div className="controls">
      <button className="btn icon" onClick={player.reset} aria-label="Back to start" title="Back to start"><Ico d="M6 5v14M18 6l-8 6 8 6z" /></button>
      <button className="btn icon" onClick={() => player.step(-1)} disabled={i === 0} aria-label="Previous step" title="Previous step"><Ico d="M15 6l-6 6 6 6" /></button>
      {playing
        ? <button className="btn primary" onClick={player.pause} style={{ minWidth: 96 }}><Ico d="M8 5v14M16 5v14" />Pause</button>
        : <button className="btn primary" onClick={player.play} style={{ minWidth: 96 }}><Ico fill d="M7 4.5v15l12.5-7.5z" />{i >= n - 1 ? 'Replay' : 'Play'}</button>}
      <button className="btn icon" onClick={() => player.step(1)} disabled={i >= n - 1} aria-label="Next step" title="Next step"><Ico d="M9 6l6 6-6 6" /></button>
      <input type="range" min={0} max={Math.max(0, n - 1)} value={i} onChange={(e) => player.seek(+e.target.value)} aria-label="Step" />
      <span className="step">{i + 1} / {n}</span>
      <select value={speed} onChange={(e) => player.setSpeed(+e.target.value)} aria-label="Speed" className="input">
        {[0.5, 1, 2, 4, 8].map((s) => <option key={s} value={s}>{s}×</option>)}
      </select>
    </div>
  )
}

/** Shows the narration of the current frame plus the event log up to it. */
export function Narration({ frames, i }) {
  const ref = useRef(null)
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight }, [i])
  const f = frames[i] || {}
  return (
    <div className="narration">
      <div className="now"><span className="badge">Step {i + 1}</span> {f.msg}</div>
      <div className="log" ref={ref}>
        {frames.slice(0, i + 1).map((fr, k) => fr.event && (
          <div key={k} className={'log-line ' + (fr.level || '')}><span className="mono muted">{String(k + 1).padStart(3, ' ')}</span> {fr.event}</div>
        ))}
      </div>
    </div>
  )
}
