import { useMemo, useState } from 'react'
import { ExecutionPanel } from '../components/Execution'
import ModulePage from '../components/ModulePage'
import { Controls, Narration, usePlayer } from '../components/Player'
import { Callout, Code, NumberInput, Segmented, Stat, Worker } from '../components/ui'
import { color, rng } from '../sim'

/* ---------------- Module 4: Race condition ---------------- */

export function raceFrames(nThreads, incs, mode, seed) {
  const r = rng(seed)
  const ops = mode === 'mutex' ? ['lock', 'read', 'add', 'write', 'unlock'] : ['read', 'add', 'write']
  const th = Array.from({ length: nThreads }, () => ({ pc: 0, done: 0, reg: null }))
  let counter = 0, lock = null
  const frames = [{ counter, th: th.map((t) => ({ ...t })), lock, msg: `counter = 0. ${nThreads} threads will each do counter++ ${incs} time(s). Expected final value: ${nThreads * incs}.` }]
  for (let guard = 0; guard < 500; guard++) {
    const runnable = th.map((t, i) => i).filter((i) => th[i].done < incs && !(ops[th[i].pc] === 'lock' && lock !== null && lock !== i))
    if (!runnable.length) break
    // mostly stay on the same thread for a few ops, but switch often enough to show interleaving
    const i = runnable[Math.floor(r() * runnable.length)]
    const t = th[i]
    const op = ops[t.pc]
    let event, level = ''
    if (op === 'lock') { lock = i; event = `T${i}: lock(m) acquired` }
    else if (op === 'unlock') { lock = null; event = `T${i}: unlock(m)` }
    else if (op === 'read') {
      t.reg = counter; event = `T${i}: reg = counter  (reads ${counter})`
      if (th.some((o, k) => k !== i && o.reg !== null)) { event += ' ⚠ another thread is mid-update'; level = 'warn' }
    } else if (op === 'add') { t.reg += 1; event = `T${i}: reg = reg + 1  (${t.reg})` }
    else if (op === 'write') {
      const lost = t.reg <= counter
      counter = t.reg; t.reg = null
      event = `T${i}: counter = reg  (writes ${counter})` + (lost ? ' ✖ overwrote another thread\'s update: LOST UPDATE' : '')
      if (lost) level = 'bad'
    }
    t.pc = (t.pc + 1) % ops.length
    if (t.pc === 0) t.done++
    const blocked = mode === 'mutex' ? th.map((o, k) => k !== lock && ops[o.pc] === 'lock' && lock !== null && o.done < incs) : []
    frames.push({ counter, th: th.map((x) => ({ ...x })), lock, active: i, op, blocked, event, level,
      msg: event + (blocked.some(Boolean) ? `  — ${blocked.map((b, k) => (b ? `T${k}` : null)).filter(Boolean).join(', ')} blocked on the mutex.` : '') })
  }
  const expected = nThreads * incs
  frames.push({ ...frames[frames.length - 1], active: null, done: true, event: `Final counter = ${counter}, expected ${expected}`, level: counter === expected ? 'ok' : 'bad',
    msg: counter === expected ? `Correct: counter = ${counter}.` : `Race condition: counter = ${counter} but expected ${expected} (${expected - counter} update(s) lost).` })
  return { frames, ops }
}

export function RaceModule({ mod }) {
  const [n, setN] = useState(2)
  const [incs, setIncs] = useState(3)
  const [mode, setMode] = useState('unsafe')
  const [seed, setSeed] = useState(3)
  const { frames, ops } = useMemo(() => raceFrames(n, incs, mode, seed), [n, incs, mode, seed])
  const pl = usePlayer(frames, [n, incs, mode, seed])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <div className="field"><span>Version</span><Segmented value={mode} onChange={setMode} options={[['unsafe', 'Unsynchronized'], ['mutex', 'With mutex']]} /></div>
        <NumberInput label="Threads" min={2} max={4} value={n} onChange={setN} />
        <NumberInput label="Increments each" min={1} max={6} value={incs} onChange={setIncs} />
        <button className="btn" onClick={() => setSeed((s) => s + 1)}>New interleaving</button>
      </div>
      <Controls player={pl} />
      <div className="race-view">
        <div className={'shared-var ' + (f.done ? (f.counter === n * incs ? 'ok' : 'bad') : '')}>
          <small>shared counter</small><b>{f.counter}</b><small>expected {n * incs}</small>
          {mode === 'mutex' && <div className="lock">🔒 mutex: {f.lock === null || f.lock === undefined ? 'free' : `held by T${f.lock}`}</div>}
        </div>
        <div className="workers">
          {f.th.map((t, i) => (
            <Worker key={i} id={i} label={`Thread ${i}`} state={f.blocked?.[i] ? 'blocked' : f.active === i ? 'running' : t.done >= incs ? 'done' : 'ready'}>
              <div className="small mono">register: {t.reg ?? '—'}</div>
              <div className="small">increments done: {t.done}/{incs}</div>
              <div className="ops">{ops.map((o, k) => <span key={k} className={k === t.pc && t.done < incs ? 'next' : ''}>{o}</span>)}</div>
            </Worker>
          ))}
        </div>
      </div>
      <Narration frames={frames} i={pl.i} />
      <Callout title="Why it happens:">counter++ is not one instruction. It is read → add → write. If a thread is interrupted between its read and its write, another thread's update is overwritten. Wrapping the three steps in a mutex makes them a <i>critical section</i> that only one thread executes at a time.</Callout>
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>A <b>race condition</b> occurs when the result depends on the unpredictable timing of threads accessing shared data, and at least one access is a write. The classic example is several threads incrementing a shared counter (or depositing into the same bank account) without synchronization.</p>}
      concepts={[['Shared data', 'The counter / account balance is visible to all threads.'], ['Non-atomic update', 'Read-modify-write can be interleaved.'], ['Lost update', 'One thread overwrites a value another thread already updated.'], ['Fix', 'Mutex (critical section) or an atomic operation.']]}
      simulation={sim}
      execution={<>
        <p className="muted">Run the same workload unsafely and then with <code>mutex</code> or <code>atomic</code>. The unsafe version usually loses thousands of updates on a multi-core CPU.</p>
        <ExecutionPanel program="race" initialVariant="unsafe" />
      </>}
      code={<Code>{`// unsafe: three separate steps
long tmp = counter;  tmp = tmp + 1;  counter = tmp;

// mutex: one thread at a time in the critical section
pthread_mutex_lock(&lock);  counter = counter + 1;  pthread_mutex_unlock(&lock);

// atomic: hardware read-modify-write
atomic_fetch_add(&acounter, 1);`}</Code>}
    />
  )
}

/* ---------------- Module 5: Mutexes and semaphores ---------------- */

export function semFrames(n, permits, rounds, seed) {
  const r = rng(seed)
  const th = Array.from({ length: n }, () => ({ st: 'outside', left: 1 + Math.floor(r() * 3), done: 0 }))
  let avail = permits
  const queue = []
  const frames = [{ th: th.map((t) => ({ ...t })), avail, queue: [], msg: `${n} threads share a resource guarded by ${permits === 1 ? 'a mutex (binary)' : `a counting semaphore with ${permits} permits`}.` }]
  for (let tick = 1; tick < 200; tick++) {
    const ev = []
    th.forEach((t, i) => {
      if (t.st === 'inside') {
        if (--t.left <= 0) {
          t.st = 'outside'; t.done++; t.left = 1 + Math.floor(r() * 3)
          if (queue.length) { const j = queue.shift(); th[j].st = 'inside'; th[j].left = 2 + Math.floor(r() * 2); ev.push(`T${i}: ${permits === 1 ? 'unlock' : 'sem_post'} → wakes T${j}, which enters`) }
          else { avail++; ev.push(`T${i}: ${permits === 1 ? 'unlock' : 'sem_post'} (permits ${avail})`) }
        }
      } else if (t.st === 'outside' && t.done < rounds) {
        if (--t.left <= 0) {
          if (avail > 0) { avail--; t.st = 'inside'; t.left = 2 + Math.floor(r() * 2); ev.push(`T${i}: ${permits === 1 ? 'lock' : 'sem_wait'} succeeds (permits ${avail})`) }
          else { t.st = 'waiting'; queue.push(i); ev.push(`T${i}: ${permits === 1 ? 'lock' : 'sem_wait'} blocks — no permit`) }
        }
      }
    })
    const inside = th.filter((t) => t.st === 'inside').length
    frames.push({ th: th.map((t) => ({ ...t })), avail, queue: queue.slice(), inside, event: ev.join('; ') || null,
      msg: `Tick ${tick}: ${inside} thread(s) in the critical section, ${queue.length} waiting, ${avail} permit(s) free.` })
    if (th.every((t) => t.done >= rounds)) break
  }
  return frames
}

export function SyncModule({ mod }) {
  const [kind, setKind] = useState('mutex')
  const [n, setN] = useState(5)
  const [permits, setPermits] = useState(2)
  const [rounds, setRounds] = useState(2)
  const k = kind === 'mutex' ? 1 : permits
  const frames = useMemo(() => semFrames(n, k, rounds, 9), [n, k, rounds])
  const pl = usePlayer(frames, [n, k, rounds])
  const f = pl.frame
  const maxInside = Math.max(...frames.slice(0, pl.i + 1).map((x) => x.inside || 0))
  const sim = (
    <>
      <div className="form-row">
        <div className="field"><span>Primitive</span><Segmented value={kind} onChange={setKind} options={[['mutex', 'Mutex'], ['semaphore', 'Counting semaphore']]} /></div>
        <NumberInput label="Threads" min={2} max={8} value={n} onChange={setN} />
        {kind === 'semaphore' && <NumberInput label="Permits" min={1} max={6} value={permits} onChange={setPermits} />}
        <NumberInput label="Entries per thread" min={1} max={5} value={rounds} onChange={setRounds} />
      </div>
      <Controls player={pl} />
      <div className="cs-view">
        <div className="cs-zone outside">
          <h5>Remainder section</h5>
          {f.th.map((t, i) => t.st === 'outside' && <span key={i} className="chip" style={{ '--c': color(i) }}>T{i}{t.done >= rounds ? ' ✓' : ''}</span>)}
        </div>
        <div className="cs-zone queue">
          <h5>Wait queue</h5>
          {f.queue.map((i) => <span key={i} className="chip" style={{ '--c': color(i) }}>T{i}</span>)}
        </div>
        <div className="cs-zone inside">
          <h5>Critical section</h5>
          <div className="permits">{Array.from({ length: k }, (_, x) => <span key={x} className={x < f.avail ? 'free' : 'used'} />)}</div>
          {f.th.map((t, i) => t.st === 'inside' && <span key={i} className="chip big" style={{ '--c': color(i) }}>T{i}</span>)}
        </div>
      </div>
      <div className="stats">
        <Stat label="Free permits" value={`${f.avail}/${k}`} />
        <Stat label="Max inside so far" value={maxInside} tone={maxInside <= k ? 'ok' : 'bad'} />
        <Stat label="Waiting" value={f.queue.length} />
      </div>
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>A <b>critical section</b> is code that accesses a shared resource. A <b>mutex</b> (mutual exclusion lock) lets exactly one thread in at a time: <code>lock</code> blocks if another thread holds it, <code>unlock</code> releases it. A <b>counting semaphore</b> holds a number of <i>permits</i>: <code>sem_wait</code> takes a permit or blocks when none are left, <code>sem_post</code> returns one and wakes a waiting thread. A semaphore with one permit behaves like a mutex.</p>}
      concepts={[['Mutual exclusion', 'At most one thread inside (mutex).'], ['Bounded access', 'At most K threads inside (semaphore with K permits).'], ['Blocking', 'Waiting threads sleep instead of spinning.'], ['Ownership', 'A mutex must be unlocked by the thread that locked it.']]}
      simulation={sim}
      execution={<ExecutionPanel program="semaphore" initialVariant="semaphore" note="The program measures how many threads were inside the protected section at the same time." />}
      code={<Code>{`sem_init(&sem, 0, PERMITS);
void *worker(void *arg) {
    sem_wait(&sem);          // take a permit (blocks at 0)
    use_shared_resource();   // at most PERMITS threads here
    sem_post(&sem);          // give the permit back
}`}</Code>}
    />
  )
}

/* ---------------- Module 6: Producer-consumer ---------------- */

export function pcFrames(np, nc, cap, items, pSpeed, cSpeed, seed) {
  const r = rng(seed)
  const buf = []
  const prod = Array.from({ length: np }, () => ({ made: 0, st: 'ready' }))
  const cons = Array.from({ length: nc }, () => ({ ate: 0, st: 'ready', last: null }))
  const total = np * items
  let consumed = 0, fullWaits = 0, emptyWaits = 0
  const snap = (extra) => ({ buf: buf.slice(), prod: prod.map((x) => ({ ...x })), cons: cons.map((x) => ({ ...x })), consumed, fullWaits, emptyWaits, ...extra })
  const frames = [snap({ msg: `Buffer of ${cap} slots. ${np} producer(s) will each make ${items} item(s); ${nc} consumer(s) remove them.` })]
  for (let tick = 0; tick < 400 && consumed < total; tick++) {
    const actors = [...prod.map((_, i) => ['P', i]), ...cons.map((_, i) => ['C', i])].sort(() => r() - 0.5)
    for (const [kind, i] of actors) {
      if (kind === 'P') {
        const p = prod[i]
        if (p.made >= items) { p.st = 'done'; continue }
        if (r() > pSpeed / 10) { p.st = 'producing'; continue }
        if (buf.length >= cap) {
          if (p.st !== 'blocked') { fullWaits++; frames.push(snap({ event: `P${i}: sem_wait(empty) blocks — buffer FULL`, level: 'warn', msg: `Producer ${i} must wait: no empty slot.` })) }
          p.st = 'blocked'; prod[i] = p; continue
        }
        buf.push({ p: i, v: `${i}.${p.made}` }); p.made++; p.st = 'ready'
        frames.push(snap({ event: `P${i}: put item ${i}.${p.made - 1} (count=${buf.length})`, msg: `Producer ${i}: wait(empty) → lock → put → unlock → post(full).` }))
      } else {
        const c = cons[i]
        if (consumed >= total) { c.st = 'done'; continue }
        if (r() > cSpeed / 10) { c.st = 'consuming'; continue }
        if (!buf.length) {
          if (c.st !== 'blocked') { emptyWaits++; frames.push(snap({ event: `C${i}: sem_wait(full) blocks — buffer EMPTY`, level: 'warn', msg: `Consumer ${i} must wait: nothing to take.` })) }
          c.st = 'blocked'; continue
        }
        const it = buf.shift(); c.ate++; c.last = it; c.st = 'ready'; consumed++
        frames.push(snap({ event: `C${i}: took item ${it.v} (count=${buf.length})`, msg: `Consumer ${i}: wait(full) → lock → take → unlock → post(empty).` }))
      }
    }
  }
  frames.push(snap({ done: true, event: `All ${total} items produced and consumed`, level: 'ok', msg: `Done: ${consumed}/${total} consumed, ${fullWaits} producer wait(s) on full, ${emptyWaits} consumer wait(s) on empty. No item lost or duplicated.` }))
  return frames
}

export function ProdConsModule({ mod }) {
  const [np, setNp] = useState(2)
  const [nc, setNc] = useState(2)
  const [cap, setCap] = useState(4)
  const [items, setItems] = useState(5)
  const [ps, setPs] = useState(7)
  const [cs, setCs] = useState(4)
  const frames = useMemo(() => pcFrames(np, nc, cap, items, ps, cs, 5), [np, nc, cap, items, ps, cs])
  const pl = usePlayer(frames, [np, nc, cap, items, ps, cs])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Producers" min={1} max={4} value={np} onChange={setNp} />
        <NumberInput label="Consumers" min={1} max={4} value={nc} onChange={setNc} />
        <NumberInput label="Buffer size" min={1} max={10} value={cap} onChange={setCap} />
        <NumberInput label="Items per producer" min={1} max={12} value={items} onChange={setItems} />
        <NumberInput label="Producer speed" min={1} max={10} value={ps} onChange={setPs} />
        <NumberInput label="Consumer speed" min={1} max={10} value={cs} onChange={setCs} />
      </div>
      <Controls player={pl} />
      <div className="pc-view">
        <div className="workers col">{f.prod.map((p, i) => <Worker key={i} id={i} label={`Producer ${i}`} state={p.st}><div className="small">made {p.made}/{items}</div></Worker>)}</div>
        <div className="buffer-wrap">
          <div className="sem-row"><span>empty = {cap - f.buf.length}</span><span>mutex</span><span>full = {f.buf.length}</span></div>
          <div className={'buffer ' + (f.buf.length === cap ? 'full' : f.buf.length === 0 ? 'empty' : '')}>
            {Array.from({ length: cap }, (_, k) => <div key={k} className="slot">{f.buf[k] && <span className="item" style={{ '--c': color(f.buf[k].p) }}>{f.buf[k].v}</span>}</div>)}
          </div>
          <div className="muted small center">{f.buf.length === cap ? 'BUFFER FULL — producers block' : f.buf.length === 0 ? 'BUFFER EMPTY — consumers block' : `${f.buf.length}/${cap} slots used`}</div>
        </div>
        <div className="workers col">{f.cons.map((c, i) => <Worker key={i} id={i + 4} label={`Consumer ${i}`} state={c.st}><div className="small">consumed {c.ate}{c.last ? ` (last ${c.last.v})` : ''}</div></Worker>)}</div>
      </div>
      <div className="stats">
        <Stat label="Consumed" value={`${f.consumed}/${np * items}`} />
        <Stat label="Waits on full" value={f.fullWaits} />
        <Stat label="Waits on empty" value={f.emptyWaits} />
      </div>
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>Producers generate items and place them into a <b>bounded buffer</b>; consumers remove them. Two conditions must be handled: a producer must wait when the buffer is <b>full</b>, and a consumer must wait when it is <b>empty</b>. The classic solution uses two counting semaphores (<code>empty</code> slots, <code>full</code> slots) and a mutex protecting the buffer indices.</p>}
      concepts={[['empty semaphore', 'Starts at N; producers wait on it.'], ['full semaphore', 'Starts at 0; consumers wait on it.'], ['mutex', 'Protects head/tail/count updates.'], ['Correctness', 'Every produced item is consumed exactly once.']]}
      simulation={sim}
      execution={<ExecutionPanel program="prodcons" initialVariant="semaphore" note="The program checks that the sum of produced values equals the sum of consumed values and counts how often each side had to wait." />}
      code={<Code>{`void put(int v) {                    void take(int *v) {
    sem_wait(&empty_slots);              sem_wait(&full_slots);
    pthread_mutex_lock(&m);              pthread_mutex_lock(&m);
    buf[tail] = v; tail = (tail+1)%N;    *v = buf[head]; head = (head+1)%N;
    pthread_mutex_unlock(&m);            pthread_mutex_unlock(&m);
    sem_post(&full_slots);               sem_post(&empty_slots);
}                                     }`}</Code>}
    />
  )
}
