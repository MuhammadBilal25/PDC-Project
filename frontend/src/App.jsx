import { Component, useEffect, useState } from 'react'
import { BackendProvider, useBackend } from './components/backend'
import Overview, { toolchainFacts } from './components/Overview'
import { AboutPage, HistoryPage, ModulesPage } from './components/pages'
import { Icon } from './components/ui'
import { MODULES } from './modules'
import { ThemeProvider, useTheme } from './theme'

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

/** '' | 'modules' | 'modules/search' | 'm/<id>[/run|/code]' | 'history' | 'about' */
function parseRoute(route) {
  const [head, id, tab] = route.split('/')
  if (head === 'm') {
    const mod = MODULES.find((m) => m.id === id)
    return { page: mod ? 'module' : 'missing', mod, mode: tab === 'run' ? 'exec' : tab === 'code' ? 'code' : 'sim' }
  }
  if (head === 'modules') return { page: 'modules', focus: id === 'search' }
  if (head === 'history' || head === 'about') return { page: head }
  return { page: route ? 'missing' : 'overview' }
}

function BackendPill() {
  const { health, error, loading, refresh } = useBackend()
  if (error) return <button className="status-pill bad" onClick={refresh} title={error}><span className="status-dot" />backend offline · retry</button>
  if (loading || !health) return <span className="status-pill"><span className="status-dot" style={{ background: 'var(--muted)' }} />checking backend…</span>
  const f = toolchainFacts(health)
  const ready = health.execution?.native && health.execution?.mpi
  return (
    <span className="status-pill" title={health.toolchain.platform}>
      <span className={'status-dot' + (ready ? ' pulse' : '')} style={ready ? undefined : { background: 'var(--warn)' }} />
      backend · {/wsl/i.test(health.toolchain.platform) ? 'wsl2' : (f?.platform || '').split(' ')[0].toLowerCase()} · {f?.cpus} cpu{ready ? '' : ' · toolchain missing'}
    </span>
  )
}

const RAIL = [
  ['overview', 'Overview', '#/', (r) => r.page === 'overview'],
  ['modules', 'Modules', '#/modules', (r) => r.page === 'modules' || (r.page === 'module' && r.mod.id !== 'performance')],
  ['speedup', 'Speedup', '#/m/performance', (r) => r.page === 'module' && r.mod.id === 'performance'],
  ['history', 'History', '#/history', (r) => r.page === 'history'],
  ['about', 'About', '#/about', (r) => r.page === 'about'],
]

function Shell() {
  const route = useHashRoute()
  const r = parseRoute(route)
  const { theme, toggle } = useTheme()

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); window.location.hash = '#/modules/search' }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  let content, crumb
  if (r.page === 'module') {
    const C = r.mod.component
    const idx = MODULES.indexOf(r.mod)
    const prev = MODULES[idx - 1], next = MODULES[idx + 1]
    crumb = `Modules / ${String(r.mod.num).padStart(2, '0')} ${r.mod.title}`
    content = (
      <>
        <C key={r.mod.id + r.mode} mod={{ ...r.mod, initialMode: r.mode }} />
        <nav className="pager" aria-label="Other modules">
          {prev ? <a href={`#/m/${prev.id}`} className="btn">← {String(prev.num).padStart(2, '0')} {prev.title}</a> : <span />}
          {next && <a href={`#/m/${next.id}`} className="btn">{String(next.num).padStart(2, '0')} {next.title} →</a>}
        </nav>
      </>
    )
  } else if (r.page === 'modules') { crumb = 'Modules'; content = <ModulesPage focus={r.focus} key={route} /> }
  else if (r.page === 'history') { crumb = 'History'; content = <HistoryPage /> }
  else if (r.page === 'about') { crumb = 'About'; content = <AboutPage /> }
  else if (r.page === 'overview') { crumb = 'Control room'; content = <Overview /> }
  else { crumb = 'Not found'; content = <div className="empty"><b>Page not found</b><a className="btn" href="#/">Back to the control room</a></div> }

  return (
    <div className="app">
      <header className="topbar">
        <a href="#/" className="brand">
          <span className="brand-mark"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 4h14M2 9h8M2 14h11" strokeWidth="2.4" strokeLinecap="round" /></svg></span>
          <b>ParallelLab</b>
        </a>
        <span className="crumb" aria-hidden="true">/</span>
        <span className="crumb">{crumb}</span>
        <a href="#/modules/search" className="search-btn"><Icon name="search" size={16} /><span>Search modules and programs</span><kbd>Ctrl K</kbd></a>
        <div className="top-actions">
          <BackendPill />
          <button className="btn" onClick={toggle} aria-pressed={theme === 'light'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />{theme === 'dark' ? 'Projector mode' : 'Dark mode'}
          </button>
          <a className="btn primary" href="#/m/race/run"><Icon name="plus" size={15} />New run</a>
        </div>
      </header>
      <div className="body">
        <nav className="rail" aria-label="Main">
          {RAIL.map(([icon, label, href, on]) => (
            <a key={icon} href={href} className={on(r) ? 'active' : ''} aria-current={on(r) ? 'page' : undefined}>
              <Icon name={icon} size={20} />{label}
            </a>
          ))}
        </nav>
        <main className="content"><ErrorBoundary route={route}>{content}</ErrorBoundary></main>
      </div>
      <footer className="footer">ParallelLab · React + FastAPI + C (Pthreads, OpenMP, Open MPI) · Measured results depend on hardware, compiler and system load.</footer>
    </div>
  )
}

export default function App() {
  return <ThemeProvider><BackendProvider><Shell /></BackendProvider></ThemeProvider>
}
