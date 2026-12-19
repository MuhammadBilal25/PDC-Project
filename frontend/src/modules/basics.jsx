import { useMemo, useState } from 'react'
import { Controls, Narration, usePlayer } from '../components/Player'
import { BenchmarkPanel, ExecutionPanel } from '../components/Execution'
import ModulePage from '../components/ModulePage'
import { Code, Gantt, NumberInput, Segmented, Select, Stat, Worker } from '../components/ui'
import { blocks, color, randomArray, schedule } from '../sim'

/* ---------------- Module 1: Sequential vs Parallel ---------------- */

function seqParFrames(costs, p, overhead) {
  const par = schedule(costs, p, 'static')
  const seqT = costs.reduce((a, b) => a + b, 0)
  const parT = par.makespan + overhead
  const frames = [
    { phase: 'problem', t: 0, msg: `The problem: process ${costs.length} independent tasks (numbers show the cost of each).`, event: 'Problem defined' },
    { phase: 'decompose', t: 0, msg: 'Decomposition: the problem is split into independent tasks that can run at the same time.', event: `Decomposed into ${costs.length} tasks` },
    { phase: 'distribute', t: 0, msg: `Distribution: the tasks are divided into ${p} contiguous blocks, one block per worker.`, event: `Assigned blocks to ${p} workers` },
  ]
  const T = Math.max(seqT, parT)
  const step = Math.max(1, Math.ceil(T / 24))
  for (let t = step; t < T + step; t += step) {
    const tt = Math.min(t, T)
    const seqDone = (() => { let s = 0, k = 0; while (k < costs.length && s + costs[k] <= tt) s += costs[k++]; return k })()
    const parDone = par.segments.filter((s) => s.end <= tt).length
    frames.push({ phase: 'run', t: tt, msg: `Time ${tt}: sequential finished ${seqDone}/${costs.length} tasks, parallel finished ${parDone}/${costs.length}.`,
      event: tt >= parT && tt - step < parT ? `Parallel version finished at t=${parT}` : tt >= seqT && tt - step < seqT ? `Sequential version finished at t=${seqT}` : null })
  }
  frames.push({ phase: 'collect', t: T, msg: `Collection: each worker returns a partial result which is combined into the final answer. Speedup = ${seqT} / ${parT} = ${(seqT / parT).toFixed(2)}×.`, event: 'Partial results combined' })
  return { frames, par, seqT, parT }
}

export function SeqVsParModule({ mod }) {
  const [n, setN] = useState(12)
  const [p, setP] = useState(4)
  const [kind, setKind] = useState('equal')
  const [overhead, setOverhead] = useState(2)
  const costs = useMemo(() => (kind === 'equal' ? Array(n).fill(4) : randomArray(n, 11, 8)), [n, kind])
  const { frames, par, seqT, parT } = useMemo(() => seqParFrames(costs, p, overhead), [costs, p, overhead])
  const pl = usePlayer(frames, [costs, p, overhead])
  const f = pl.frame
  const owner = (t) => par.segments.find((s) => s.task === t).worker
  const seqSegs = []
  costs.reduce((s, c, t) => { seqSegs.push({ worker: 0, start: s, end: s + c, label: `t${t}`, colorIdx: 0 }); return s + c }, 0)

  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Tasks" min={2} max={32} value={n} onChange={setN} />
        <NumberInput label="Workers" min={1} max={8} value={p} onChange={setP} />
        <Select label="Task costs" value={kind} onChange={setKind} options={[['equal', 'Equal'], ['random', 'Uneven (random)']]} />
        <NumberInput label="Parallel overhead" min={0} max={20} value={overhead} onChange={setOverhead} hint="thread start/join cost" />
      </div>
      <Controls player={pl} />
      <div className="tasks">
        {costs.map((c, t) => (
          <div key={t} className="task-chip" style={{ '--c': f.phase === 'problem' ? 'var(--neutral)' : f.phase === 'decompose' ? 'var(--neutral)' : color(owner(t)) }}>
            <small>t{t}</small>{c}
          </div>
        ))}
      </div>
      {f.phase !== 'problem' && f.phase !== 'decompose' && (
        <>
          <h4>Sequential (1 worker)</h4>
          <Gantt rows={['CPU 0']} segments={seqSegs.map((s) => ({ ...s, color: 'var(--neutral)' }))} total={Math.max(seqT, parT)} cursor={f.t} />
          <h4>Parallel ({p} workers)</h4>
          <Gantt rows={Array.from({ length: p }, (_, w) => `Worker ${w}`)} total={Math.max(seqT, parT)} cursor={f.t}
            segments={[...par.segments.map((s) => ({ ...s, label: `t${s.task}` })), ...(overhead ? Array.from({ length: p }, (_, w) => ({ worker: w, start: par.makespan, end: par.makespan + overhead, kind: 'overhead', color: 'var(--surface2)', label: 'join' })) : [])]} />
        </>
      )}
      <div className="stats">
        <Stat label="Sequential time" value={seqT} />
        <Stat label="Parallel time" value={parT} />
        <Stat label="Speedup" value={`${(seqT / parT).toFixed(2)}×`} tone="ok" />
        <Stat label="Efficiency" value={`${((seqT / parT / p) * 100).toFixed(0)}%`} />
      </div>
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>In <b>sequential execution</b> one worker performs every step in order. In <b>parallel execution</b> the problem is <i>decomposed</i> into tasks, the tasks are <i>distributed</i> to several workers that run at the same time, and the partial results are <i>collected</i> into the final answer. The finishing time is set by the slowest worker plus any coordination overhead.</p>}
      concepts={[['Decomposition', 'Split the problem into independent tasks.'], ['Distribution', 'Assign tasks to workers (threads or processes).'], ['Collection', 'Combine partial results (join / reduce / gather).'], ['Makespan', 'Time until the last worker finishes.']]}
      simulation={sim}
      execution={<>
        <ExecutionPanel program="seqpar" note="Sums an expensive function over n elements. Compare the 'seq' variant with 'pthreads' using the same n." />
        <h3>Sequential vs parallel comparison</h3>
        <BenchmarkPanel program="seqpar" />
      </>}
    />
  )
}

/* ---------------- Module 2: Threads and Processes ---------------- */

function tpFrames(model, p) {
  const fr = []
  if (model === 'threads') {
    fr.push({ step: 0, msg: 'One process starts. It owns one address space: code, heap/global data and open files.', event: 'Process created (PID 4120)' })
    for (let i = 0; i < p; i++) fr.push({ step: 1, created: i + 1, msg: `Thread ${i} is created inside the same process. It gets its own stack and registers but shares the heap.`, event: `Thread ${i} created (TID ${4121 + i})` })
    for (let i = 0; i < p; i++) fr.push({ step: 2, created: p, writer: i, shared: i + 1, msg: `Thread ${i} writes directly into the shared array: no copying needed, but access must be synchronized.`, event: `T${i}: shared[${i}] = ${(i + 1) * 10}` })
    fr.push({ step: 3, created: p, shared: p, msg: 'All threads see the same memory. This is the shared-memory model used by Pthreads and OpenMP.', event: 'Main thread reads all results from shared memory' })
  } else {
    for (let i = 0; i < p; i++) fr.push({ step: 1, created: i + 1, msg: `Process (rank) ${i} is started with its own private address space.`, event: `Rank ${i} started (PID ${5000 + i})` })
    for (let i = 0; i < p; i++) fr.push({ step: 2, created: p, writer: i, shared: i + 1, msg: `Rank ${i} computes into its private memory. Nobody else can read it directly.`, event: `rank ${i}: local = ${(i + 1) * 10}` })
    for (let i = 1; i < p; i++) fr.push({ step: 3, created: p, shared: p, msg_from: i, msg: `Rank ${i} must send its value to rank 0 as an explicit message.`, event: `rank ${i} -> rank 0: MPI_Send(${(i + 1) * 10})` })
    fr.push({ step: 4, created: p, shared: p, msg: 'Rank 0 has received all values. This is the distributed-memory model used by MPI.', event: 'rank 0 combined all messages' })
  }
  return fr
}

export function ThreadsProcessesModule({ mod }) {
  const [model, setModel] = useState('threads')
  const [p, setP] = useState(4)
  const frames = useMemo(() => tpFrames(model, p), [model, p])
  const pl = usePlayer(frames, [model, p])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <div className="field"><span>Model</span><Segmented value={model} onChange={setModel} options={[['threads', 'Threads (shared memory)'], ['processes', 'Processes (distributed memory)']]} /></div>
        <NumberInput label="Workers" min={2} max={8} value={p} onChange={setP} />
      </div>
      <Controls player={pl} />
      {model === 'threads' ? (
        <div className="process-box">
          <div className="process-title">Process PID 4120 — one address space</div>
          <div className="mem shared">
            <span className="muted small">Shared heap: int shared[{p}]</span>
            <div className="cells">{Array.from({ length: p }, (_, i) => <div key={i} className={'cell ' + (i < (f.shared || 0) ? 'filled' : '')} style={{ '--c': color(i) }}>{i < (f.shared || 0) ? (i + 1) * 10 : '·'}</div>)}</div>
          </div>
          <div className="workers">
            {Array.from({ length: f.created || 0 }, (_, i) => (
              <Worker key={i} id={i} label={`Thread ${i}`} state={f.writer === i ? 'writing' : f.step >= 3 ? 'done' : 'running'}>
                <div className="mem small">own stack + registers</div>
              </Worker>
            ))}
          </div>
        </div>
      ) : (
        <div className="workers">
          {Array.from({ length: f.created || 0 }, (_, i) => (
            <div key={i} className="process-box mini">
              <div className="process-title">Rank {i} · PID {5000 + i}</div>
              <div className="mem">private: local = <b>{i < (f.shared || 0) ? (i + 1) * 10 : '?'}</b></div>
              {f.msg_from === i && <div className="msg-fly" style={{ '--c': color(i) }}>✉ send {(i + 1) * 10} → rank 0</div>}
              {i === 0 && f.step === 4 && <div className="mem">received: {Array.from({ length: p }, (_, k) => (k + 1) * 10).join(', ')}</div>}
            </div>
          ))}
        </div>
      )}
      <Narration frames={frames} i={pl.i} />
      <table className="table compare">
        <thead><tr><th></th><th>Thread</th><th>Process</th></tr></thead>
        <tbody>
          <tr><td>Memory</td><td>Shares heap and globals with sibling threads</td><td>Private address space</td></tr>
          <tr><td>Communication</td><td>Read/write shared variables (needs synchronization)</td><td>Explicit messages (MPI_Send/Recv)</td></tr>
          <tr><td>Creation cost</td><td>Low</td><td>Higher</td></tr>
          <tr><td>Identity</td><td>Thread id (pthread_self, omp_get_thread_num)</td><td>Process id / MPI rank</td></tr>
          <tr><td>Scales to</td><td>Cores of one machine</td><td>Many machines (cluster)</td></tr>
        </tbody>
      </table>
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>A <b>process</b> is a running program with its own address space. A <b>thread</b> is an independent flow of execution <i>inside</i> a process; threads of the same process share memory. Shared-memory programming (Pthreads, OpenMP) uses threads; distributed-memory programming (MPI) uses separate processes that communicate by messages.</p>}
      concepts={[['Worker identity', 'Thread id or MPI rank decides which part of the work a worker does.'], ['Shared memory', 'All threads can read/write the same variables.'], ['Distributed memory', 'Each process has private memory; data moves by messages.']]}
      simulation={sim}
      execution={<>
        <p className="muted">Threads: the Pthreads program below creates threads in one process. Processes: the MPI program starts separate ranks.</p>
        <ExecutionPanel program="seqpar" initialVariant="pthreads" initial={{ n: 400000 }} />
        <ExecutionPanel program="mpi_collective" initialVariant="bcast" />
      </>}
    />
  )
}

/* ---------------- Module 8: Pthreads ---------------- */

const PT_CODE = [
  'int main() {',
  '  pthread_t th[P];  task_t tk[P];',
  '  for (int i = 0; i < P; i++) {',
  '    tk[i] = (task_t){ i, lo, hi };          // assign work',
  '    pthread_create(&th[i], NULL, worker, &tk[i]);',
  '  }',
  '  for (int i = 0; i < P; i++) {',
  '    pthread_join(th[i], NULL);               // wait',
  '    pthread_mutex_lock(&m); total += tk[i].partial; pthread_mutex_unlock(&m);',
  '  }',
  '}',
  'void *worker(void *arg) {  /* runs in each thread */',
  '  for (i = lo; i < hi; i++) partial += data[i];',
  '}',
]

function ptFrames(n, p, data) {
  const ranges = blocks(n, p)
  const fr = [{ line: 1, states: Array(p).fill('none'), msg: 'main() declares thread handles and per-thread task structs.', event: 'main thread starts' }]
  const st = Array(p).fill('none')
  const prog = Array(p).fill(0)
  for (let i = 0; i < p; i++) {
    st[i] = 'running'
    fr.push({ line: 4, states: st.slice(), prog: prog.slice(), msg: `pthread_create: thread ${i} starts working on elements [${ranges[i][0]}, ${ranges[i][1]}).`, event: `pthread_create(T${i}) range [${ranges[i][0]}, ${ranges[i][1]})` })
    prog.forEach((_, k) => { if (st[k] === 'running') prog[k] = Math.min(ranges[k][1] - ranges[k][0], prog[k] + 1) })
  }
  let total = 0
  const sums = ranges.map(([lo, hi]) => data.slice(lo, hi).reduce((a, b) => a + b, 0))
  for (let i = 0; i < p; i++) {
    // let threads run until thread i finishes
    while (prog[i] < ranges[i][1] - ranges[i][0]) {
      prog.forEach((_, k) => { if (st[k] === 'running') prog[k] = Math.min(ranges[k][1] - ranges[k][0], prog[k] + 1) })
      prog.forEach((v, k) => { if (st[k] === 'running' && v >= ranges[k][1] - ranges[k][0]) st[k] = 'finished' })
      fr.push({ line: 12, states: st.slice(), prog: prog.slice(), total, msg: `main is blocked in pthread_join(T${i}); threads keep computing their partial sums.` })
    }
    st[i] = 'finished'
    fr.push({ line: 7, states: st.slice(), prog: prog.slice(), total, msg: `pthread_join(T${i}) returns: thread ${i} has terminated.`, event: `pthread_join(T${i}) partial = ${sums[i]}` })
    total += sums[i]
    st[i] = 'joined'
    fr.push({ line: 8, states: st.slice(), prog: prog.slice(), total, msg: `main locks the mutex and adds ${sums[i]} to the shared total (= ${total}).`, event: `total += ${sums[i]} -> ${total}` })
  }
  fr.push({ line: 10, states: st.slice(), prog: prog.slice(), total, msg: `All threads joined. Final total = ${total} (sequential check = ${data.reduce((a, b) => a + b, 0)}).`, event: 'all threads joined' })
  return { fr, ranges }
}

export function PthreadsModule({ mod }) {
  const [n, setN] = useState(24)
  const [p, setP] = useState(3)
  const data = useMemo(() => randomArray(n, 5, 9), [n])
  const { fr, ranges } = useMemo(() => ptFrames(n, p, data), [n, p, data])
  const pl = usePlayer(fr, [n, p])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Array size" min={4} max={64} value={n} onChange={setN} />
        <NumberInput label="Threads" min={1} max={8} value={p} onChange={setP} />
      </div>
      <Controls player={pl} />
      <div className="grid2">
        <pre className="code">{PT_CODE.map((l, k) => <div key={k} className={k === f.line ? 'hl' : ''}>{l}</div>)}</pre>
        <div>
          <div className="cells wrap">
            {data.map((v, k) => {
              const w = ranges.findIndex(([lo, hi]) => k >= lo && k < hi)
              const done = f.prog && k - ranges[w][0] < f.prog[w]
              return <div key={k} className={'cell ' + (done ? 'filled' : '')} style={{ '--c': color(w) }}>{v}</div>
            })}
          </div>
          <div className="workers">
            {Array.from({ length: p }, (_, i) => (
              <Worker key={i} id={i} label={`T${i}`} state={f.states[i] === 'none' ? 'not created' : f.states[i]}>
                <div className="small">range [{ranges[i][0]}, {ranges[i][1]})</div>
              </Worker>
            ))}
          </div>
          <div className="stats"><Stat label="Shared total" value={f.total ?? 0} /></div>
        </div>
      </div>
      <Narration frames={fr} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p><b>POSIX threads</b> is the low-level C API for threads. The programmer explicitly <code>pthread_create</code>s each thread with a start function and an argument (its share of the work), and later <code>pthread_join</code>s it to wait for completion. Data shared between threads is protected with <code>pthread_mutex_t</code>, semaphores or condition variables.</p>}
      concepts={[['pthread_create', 'Start a thread running a function with an argument.'], ['pthread_join', 'Block until a thread terminates.'], ['pthread_mutex_lock/unlock', 'Protect shared data.'], ['Work assignment', 'Pass each thread its own index range.']]}
      simulation={sim}
      execution={<>
        <ExecutionPanel program="seqpar" initialVariant="pthreads" initial={{ n: 1000000 }} note="Output shows each pthread_create with its range and each pthread_join with its partial result." />
        <ExecutionPanel program="race" initialVariant="mutex" />
      </>}
      code={<Code>{PT_CODE.join('\n')}</Code>}
    />
  )
}

export const _internals = { seqParFrames, ptFrames, tpFrames }
