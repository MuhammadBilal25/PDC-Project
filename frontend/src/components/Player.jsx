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

export function Controls({ player }) {
  const { i, n, playing, speed } = player
  return (
    <div className="controls">
      <button className="btn icon" onClick={player.reset} title="Reset">⏮</button>
      <button className="btn icon" onClick={() => player.step(-1)} title="Previous step">◀</button>
      {playing
        ? <button className="btn primary" onClick={player.pause}>Pause</button>
        : <button className="btn primary" onClick={player.play}>{i >= n - 1 ? 'Replay' : 'Play'}</button>}
      <button className="btn icon" onClick={() => player.step(1)} title="Next step">▶</button>
      <input type="range" min={0} max={Math.max(0, n - 1)} value={i} onChange={(e) => player.seek(+e.target.value)} aria-label="Step" />
      <span className="muted mono">{i + 1}/{n}</span>
      <select value={speed} onChange={(e) => player.setSpeed(+e.target.value)} aria-label="Speed">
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
