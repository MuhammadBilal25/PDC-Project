import { useEffect, useRef, useState } from 'react'
import { chipGeometry } from '../sim'

const PAL = {
  static: { faces: ['#ffb547', '#e0952c', '#b8741a'], glow: 'rgba(255,181,71,.22)' },
  dynamic: { faces: ['#3fe0c5', '#2cb8a2', '#1f8e7d'], glow: 'rgba(63,224,197,.20)' },
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Animates an array of numbers towards `target` (skipped when the user prefers reduced motion). */
function useTween(target, ms = 450) {
  const [val, setVal] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    if (reduced() || from.current.length !== target.length) { from.current = target; setVal(target); return }
    const start = performance.now(), a = from.current
    let raf
    const tick = (now) => {
      const t = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - t, 3)
      const v = target.map((x, i) => a[i] + (x - a[i]) * e)
      setVal(v); from.current = v
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  return val
}

/**
 * Isometric 8-core CPU: each thread's busy time becomes the height of its core's tower.
 * `busy` holds up to 8 values; `scale` is the value that maps to a full-height tower.
 */
export default function ChipView({ busy, scale, tone = 'static', title = '8-core CPU · tower height = busy time', unit = '', note }) {
  const shown = busy.slice(0, 8)
  const h = useTween(shown)
  const pal = PAL[tone] || PAL.static
  const { faces, labels } = chipGeometry(h, scale, pal.faces)
  const fmt = (v) => (Math.abs(v - Math.round(v)) < 1e-6 || v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(1) : v.toFixed(2))
  return (
    <div className="chip3d">
      <div className="chip3d-glow" style={{ background: pal.glow }} />
      <span className="label">{title}</span>
      <svg viewBox="0 50 520 350" role="img"
        aria-label={`CPU with 8 cores; ${shown.length} busy: ${shown.map((b, i) => `core ${i} ${fmt(b)}${unit}`).join(', ')}.`}>
        {faces.map((f, i) => <polygon key={i} points={f.pts} fill={f.fill} stroke={f.stroke} strokeWidth="1" strokeLinejoin="round" />)}
        {labels.map((l, i) => (
          <text key={i} x={l.x} y={l.y} fill={l.fill} fontFamily="Geist Mono, monospace" fontSize={l.size} fontWeight="500" textAnchor="middle">{l.text}</text>
        ))}
      </svg>
      <div className="chip3d-vals">
        {shown.map((b, i) => <span key={i} className="v">c{i} <span style={{ color: pal.faces[0] }}>{fmt(b)}{unit}</span></span>)}
        {note && <span className="note">{note}</span>}
      </div>
    </div>
  )
}
