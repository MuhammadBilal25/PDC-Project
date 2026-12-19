import { Component, useEffect, useState } from 'react'
import { BackendProvider, useBackend } from './components/backend'
import { History } from './modules/performance'
import { GROUPS, MODULES } from './modules'

class ErrorBoundary extends Component {
  state = { err: null }
  static getDerivedStateFromError(err) { return { err } }
  componentDidUpdate(prev) { if (prev.route !== this.props.route && this.state.err) this.setState({ err: null }) }
  render() {
    if (this.state.err) return <div className="callout bad"><strong>Something went wrong on this page.</strong> {String(this.state.err.message)}</div>
    return this.props.children
  }
}

function useHashRoute() {
  const get = () => window.location.hash.replace(/^#\/?/, '') || ''
  const [route, setRoute] = useState(get)
  useEffect(() => {
    const on = () => { setRoute(get()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

function BackendStatus({ compact }) {
  const { health, error, loading, refresh } = useBackend()
  if (error) return <button className="status bad" onClick={refresh} title={error}>● Backend offline — simulations only</button>
  if (loading || !health) return <span className="status muted">checking backend…</span>
  const ex = health.execution
  const item = (ok, label) => <span className={'pill ' + (ok ? 'ok' : 'off')}>{ok ? '✔' : '✖'} {label}</span>
  if (compact) return <span className="status ok" title={health.toolchain.platform}>● Backend online</span>
  return (
    <div className="status-card">
      <div><b>Backend online</b> <span className="muted small">{health.toolchain.platform} · {health.toolchain.cpu_count} logical CPUs</span></div>
      <div className="pills">{item(ex.native, 'C / Pthreads / OpenMP')}{item(ex.mpi, 'Open MPI')}{item(ex.cuda, 'CUDA (optional)')}</div>
      {(!ex.native || !ex.mpi) && <p className="small muted">Missing toolchains: run the backend on Linux or WSL to enable Actual Execution Mode (see README).</p>}
    </div>
  )
}

function Sidebar({ route, open, onClose }) {
  return (
    <nav className={'sidebar ' + (open ? 'open' : '')} onClick={onClose}>
      <a href="#/" className="brand"><img src="/favicon.svg" alt="" /> ParallelLab</a>
      <a href="#/" className={route === '' ? 'active' : ''}>Dashboard</a>
      {GROUPS.map((g) => (
        <div key={g} className="nav-group">
          <div className="nav-title">{g}</div>
          {MODULES.filter((m) => m.group === g).map((m) => (
            <a key={m.id} href={`#/m/${m.id}`} className={route === `m/${m.id}` ? 'active' : ''}>
              <span className="num">{m.num}</span>{m.title}
            </a>
          ))}
        </div>
      ))}
      <div className="nav-group">
        <div className="nav-title">Results</div>
        <a href="#/history" className={route === 'history' ? 'active' : ''}>Experiment history</a>
      </div>
    </nav>
  )
}

function Dashboard() {
  return (
    <div className="dashboard">
      <section className="hero">
        <div>
          <div className="eyebrow">Parallel and Distributed Computing</div>
          <h1>ParallelLab</h1>
          <p className="lead">Learn, visualize and experiment with parallel and distributed algorithms. Watch how work is divided between threads and processes, then run the real C/C++ programs with Pthreads, OpenMP and Open MPI and measure speedup and efficiency.</p>
          <div className="hero-actions">
            <a className="btn primary" href="#/m/seq-vs-par">Start with module 1</a>
            <a className="btn" href="#/m/performance">Performance lab</a>
          </div>
        </div>
        <BackendStatus />
      </section>

      <section className="modes">
        <div className="card"><h3>Simulation Mode</h3><p>Controlled step-by-step animations of thread states, task allocation, message flow, buffer changes and synchronization events. Works entirely in the browser.</p></div>
        <div className="card"><h3>Actual Execution Mode</h3><p>The FastAPI backend compiles and runs predefined C/C++ programs (Pthreads, OpenMP, Open MPI) with validated parameters, a timeout and resource limits, and returns the output and measured runtime.</p></div>
      </section>

      <section className="workflow card">
        <h3>How to use a module</h3>
        <ol>
          <li>Select a topic</li><li>Read the explanation</li><li>Enter input or keep the sample</li>
          <li>Choose Simulation or Actual Execution</li><li>Watch worker / process activity</li><li>Review correctness, runtime, speedup and efficiency</li>
        </ol>
      </section>

      {GROUPS.map((g) => (
        <section key={g}>
          <h2 className="group-title">{g}</h2>
          <div className="module-grid">
            {MODULES.filter((m) => m.group === g).map((m) => (
              <a key={m.id} href={`#/m/${m.id}`} className={'module-card ' + (m.optional ? 'optional' : '')}>
                <span className="num">{m.num}</span>
                <h3>{m.title}</h3>
                <p>{m.summary}</p>
                <div>{m.tech.map((t) => <span key={t} className="tag">{t}</span>)}</div>
              </a>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function Main() {
  const route = useHashRoute()
  const [menu, setMenu] = useState(false)
  let content
  if (route.startsWith('m/')) {
    const mod = MODULES.find((m) => `m/${m.id}` === route)
    if (mod) {
      const C = mod.component
      const idx = MODULES.indexOf(mod)
      const prev = MODULES[idx - 1], next = MODULES[idx + 1]
      content = (
        <>
          <C key={mod.id} mod={mod} />
          <div className="pager">
            {prev ? <a href={`#/m/${prev.id}`} className="btn">← {prev.num}. {prev.title}</a> : <span />}
            {next && <a href={`#/m/${next.id}`} className="btn">{next.num}. {next.title} →</a>}
          </div>
        </>
      )
    } else content = <p>Module not found. <a href="#/">Back to dashboard</a></p>
  } else if (route === 'history') {
    content = <article className="module"><header className="module-head"><h1>Experiment history</h1><p className="lead">Every Actual Execution run and benchmark is stored in SQLite on the backend.</p></header><section className="card"><History /></section></article>
  } else content = <Dashboard />

  return (
    <div className="layout">
      <Sidebar route={route} open={menu} onClose={() => setMenu(false)} />
      <div className="main">
        <header className="topbar">
          <button className="btn icon menu-btn" onClick={() => setMenu(!menu)} aria-label="Menu">☰</button>
          <span className="muted small">Online Parallel Algorithm Simulator</span>
          <BackendStatus compact />
        </header>
        <main className="content"><ErrorBoundary route={route}>{content}</ErrorBoundary></main>
        <footer className="footer muted small">ParallelLab · React + FastAPI + C/C++ (Pthreads, OpenMP, Open MPI) · Measured results depend on hardware, compiler and system load.</footer>
      </div>
    </div>
  )
}

export default function App() {
  return <BackendProvider><Main /></BackendProvider>
}
