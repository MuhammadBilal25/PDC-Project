import { useMemo, useState } from 'react'
import { ExecutionPanel } from '../components/Execution'
import ModulePage from '../components/ModulePage'
import { Controls, Narration, usePlayer } from '../components/Player'
import { Callout, Code, NumberInput, Segmented, Stat } from '../components/ui'
import { color } from '../sim'

/* ---------- shared rank diagram ---------- */

function positions(p, w, h, ring) {
  if (!ring && p <= 4) return Array.from({ length: p }, (_, i) => ({ x: (w / (p + 1)) * (i + 1), y: h / 2 }))
  const r = Math.min(w, h) / 2 - 55
  return Array.from({ length: p }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / p
    return { x: w / 2 + r * Math.cos(a) * 1.35, y: h / 2 + r * Math.sin(a) }
  })
}

export function RankDiagram({ ranks, messages = [], ring = false, height = 320, waitFor = [] }) {
  const W = 640, H = height
  const pos = positions(ranks.length, W, H, ring)
  const arrow = (m, k, cls) => {
    const a = pos[m.from], b = pos[m.to]
    if (!a || !b) return null
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1
    const ux = dx / len, uy = dy / len, off = 46
    const curve = m.curve ?? (ranks.length <= 4 && !ring ? (m.from < m.to ? -1 : 1) * Math.min(60, len / 4) : 0)
    const x1 = a.x + ux * off, y1 = a.y + uy * off, x2 = b.x - ux * off, y2 = b.y - uy * off
    const cx = (x1 + x2) / 2 - uy * curve, cy = (y1 + y2) / 2 + ux * curve
    return (
      <g key={k} className={'msg ' + (m.kind || '') + ' ' + cls}>
        <path d={`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`} markerEnd={`url(#ah-${cls})`} style={{ stroke: m.color || color(m.from) }} />
        {m.label && <text x={cx} y={cy - 6} textAnchor="middle">{m.label}</text>}
      </g>
    )
  }
  return (
    <svg className="rank-diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="MPI processes and messages">
      <defs>
        {['m', 'w'].map((c) => (
          <marker key={c} id={`ah-${c}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" className={'arrow-head' + (c === 'w' ? ' wait' : '')} />
          </marker>
        ))}
      </defs>
      {waitFor.map((m, k) => arrow({ ...m, color: 'var(--bad)', kind: 'wait', curve: 30 }, 'w' + k, 'w'))}
      {messages.map((m, k) => arrow(m, k, 'm'))}
      {ranks.map((r, i) => (
        <g key={i} transform={`translate(${pos[i].x},${pos[i].y})`} className={'rank ' + (r.state || '')}>
          <rect x={-44} y={-34} width={88} height={68} rx={10} style={{ '--c': color(i) }} />
          <text y={-16} textAnchor="middle" className="rank-name">rank {i}</text>
          <text y={2} textAnchor="middle" className="rank-data">{r.data ?? ''}</text>
          <text y={20} textAnchor="middle" className="rank-state">{r.label ?? r.state ?? ''}</text>
        </g>
      ))}
    </svg>
  )
}

/* ---------- Module 9: MPI and Open MPI ---------- */

function introFrames(p) {
  const R = (state, data, label) => Array.from({ length: p }, (_, i) => ({ state, data: typeof data === 'function' ? data(i) : data, label: typeof label === 'function' ? label(i) : label }))
  const fr = [
    { ranks: R('', '', 'starting'), code: 0, msg: `mpirun -np ${p} ./program starts ${p} copies of the same executable (SPMD: single program, multiple data).`, event: `mpirun launched ${p} processes` },
    { ranks: R('ready', '', 'MPI_Init'), code: 1, msg: 'Every process calls MPI_Init to join MPI_COMM_WORLD.', event: 'MPI_Init on all ranks' },
    { ranks: R('ready', (i) => `rank=${i}`, `size=${p}`), code: 2, msg: 'MPI_Comm_rank / MPI_Comm_size: each process learns its id and the total number of processes.', event: 'ranks identified' },
    { ranks: R('ready', (i) => `x=${(i + 1) * 10}`, (i) => (i ? 'worker' : 'root')), code: 4, msg: 'Each rank computes on its own private data. Rank 0 is usually the coordinator ("root").', event: 'local computation' },
  ]
  const msgs = []
  for (let i = 1; i < p; i++) {
    msgs.push({ from: i, to: 0, label: `x=${(i + 1) * 10}` })
    fr.push({ ranks: R('ready', (k) => (k === 0 ? `sum=${Array.from({ length: i + 1 }, (_, z) => (z + 1) * 10).reduce((a, b) => a + b)}` : `x=${(k + 1) * 10}`), (k) => (k === i ? 'MPI_Send' : k === 0 ? 'MPI_Recv' : '')),
      messages: [{ from: i, to: 0, label: `x=${(i + 1) * 10}, tag 0` }], code: 6, msg: `Rank ${i} sends its value to rank 0 (explicit message passing — no shared memory).`, event: `rank ${i} → rank 0: ${(i + 1) * 10}` })
  }
  fr.push({ ranks: R('done', (k) => (k === 0 ? `sum=${Array.from({ length: p }, (_, z) => (z + 1) * 10).reduce((a, b) => a + b)}` : ''), 'MPI_Finalize'), code: 9, msg: 'MPI_Finalize shuts the library down. Open MPI is the MPI implementation used to compile (mpicc) and launch (mpirun) these programs.', event: 'MPI_Finalize' })
  return fr
}
const INTRO_CODE = [
  'MPI_Init(&argc, &argv);',
  'MPI_Comm_rank(MPI_COMM_WORLD, &rank);',
  'MPI_Comm_size(MPI_COMM_WORLD, &size);',
  'int x = (rank + 1) * 10;              // private data',
  'if (rank != 0) {',
  '    MPI_Send(&x, 1, MPI_INT, 0, 0, MPI_COMM_WORLD);',
  '} else {',
  '    for (r = 1; r < size; r++) { MPI_Recv(&y, 1, MPI_INT, r, 0, ...); sum += y; }',
  '}',
  'MPI_Finalize();',
]

export function MPIModule({ mod }) {
  const [p, setP] = useState(4)
  const frames = useMemo(() => introFrames(p), [p])
  const pl = usePlayer(frames, [p])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row"><NumberInput label="Processes (-np)" min={2} max={8} value={p} onChange={setP} /></div>
      <Controls player={pl} />
      <div className="grid2 wide-left">
        <RankDiagram ranks={f.ranks} messages={f.messages} ring={p > 4} />
        <pre className="code">{INTRO_CODE.map((l, k) => <div key={k} className={k === f.code || (f.code === 6 && k === 5) ? 'hl' : ''}>{l}</div>)}</pre>
      </div>
      <Narration frames={frames} i={pl.i} />
      <Callout title="Open MPI">is not an algorithm: it is a widely used open-source implementation of the MPI standard. Build with <code>mpicc prog.c -o prog</code>, run with <code>mpirun -np 4 ./prog</code>. It normally runs on Linux, WSL or a Linux server/container.</Callout>
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p><b>MPI (Message Passing Interface)</b> is the standard for distributed-memory parallel programming. A job consists of several processes (ranks), each with private memory, possibly on different machines. They cooperate only by sending and receiving messages through a <i>communicator</i> such as <code>MPI_COMM_WORLD</code>.</p>}
      concepts={[['Rank', 'Process id within a communicator (0 … size-1).'], ['Communicator', 'Group of processes that can talk (MPI_COMM_WORLD).'], ['SPMD', 'All ranks run the same program and branch on their rank.'], ['Open MPI', 'Implementation providing mpicc and mpirun.']]}
      simulation={sim}
      execution={<>
        <ExecutionPanel program="mpi_collective" initialVariant="reduce" note="Runs with mpirun -np <ranks> on the backend's Open MPI installation." />
        <ExecutionPanel program="mpi_matmul" />
      </>}
    />
  )
}

/* ---------- Module 10: Point-to-point ---------- */

export function p2pFrames(p, mode) {
  const st = Array.from({ length: p }, (_, i) => ({ state: 'ready', data: i === 0 ? 'buf ready' : 'empty', label: '' }))
  const snap = (extra) => ({ ranks: st.map((s) => ({ ...s })), ...extra })
  const fr = [snap({ msg: `Rank 0 will send a message to each of the ${p - 1} other ranks (tag = destination). Each receiver doubles the data and replies with tag 100+rank.` })]
  if (mode === 'blocking') {
    for (let r = 1; r < p; r++) {
      st[0].label = `MPI_Send → ${r}`; st[0].state = 'blocked'; st[r].label = 'MPI_Recv'; st[r].state = 'blocked'
      fr.push(snap({ messages: [{ from: 0, to: r, label: `src 0, tag ${r}` }], msg: `Rank 0 calls MPI_Send to rank ${r} and blocks until the send buffer can be reused.`, event: `0 → ${r}: MPI_Send(tag=${r})` }))
      st[r].data = `got ${r * 1000}`; st[r].label = 'matched'; st[r].state = 'ready'
      fr.push(snap({ msg: `Rank ${r}'s MPI_Recv(source=0, tag=${r}) matches the message envelope (source, tag, communicator).`, event: `rank ${r}: receive matched (source 0, tag ${r})` }))
      st[0].label = `MPI_Recv ← ${r}`; st[r].label = 'MPI_Send'; st[r].data = `×2`
      fr.push(snap({ messages: [{ from: r, to: 0, label: `tag ${100 + r}` }], msg: `Rank ${r} replies; rank 0 is blocked in MPI_Recv until the reply arrives.`, event: `${r} → 0: reply (tag=${100 + r})` }))
      st[r].state = 'done'; st[r].label = 'done'; st[0].state = 'ready'
    }
  } else {
    st[0].label = 'Isend/Irecv ×' + (p - 1); st[0].state = 'computing'
    for (let r = 1; r < p; r++) { st[r].label = 'MPI_Irecv'; st[r].state = 'waiting' }
    fr.push(snap({ messages: Array.from({ length: p - 1 }, (_, k) => ({ from: 0, to: k + 1, label: `tag ${k + 1}`, kind: 'flight' })),
      msg: 'Rank 0 posts all MPI_Isend and MPI_Irecv calls. They return immediately with request handles; the messages travel while rank 0 keeps computing.', event: `0: posted ${2 * (p - 1)} non-blocking requests` }))
    for (let r = 1; r < p; r++) { st[r].data = `got ${r * 1000}`; st[r].label = 'MPI_Wait ✓'; st[r].state = 'ready' }
    fr.push(snap({ msg: 'Each receiver completes its request with MPI_Wait, then sends the reply.', event: 'all receives complete' }))
    for (let r = 1; r < p; r++) { st[r].label = 'MPI_Send'; st[r].data = '×2' }
    fr.push(snap({ messages: Array.from({ length: p - 1 }, (_, k) => ({ from: k + 1, to: 0, label: `tag ${101 + k}` })), msg: 'All replies travel concurrently.', event: 'replies in flight' }))
    st[0].label = 'MPI_Waitall ✓'; st[0].state = 'ready'
    for (let r = 1; r < p; r++) { st[r].state = 'done'; st[r].label = 'done' }
    fr.push(snap({ msg: 'MPI_Waitall: every request on rank 0 is complete; the buffers may now be reused.', event: '0: MPI_Waitall complete' }))
  }
  fr.push({ ...fr[fr.length - 1], event: `finished in ${fr.length} communication steps`, level: 'ok', msg: mode === 'blocking' ? `Blocking: ${3 * (p - 1)} sequential steps — rank 0 handles one partner at a time.` : 'Non-blocking: communication with all partners overlaps, and rank 0 can compute while messages are in flight.' })
  return fr
}

export function P2PModule({ mod }) {
  const [p, setP] = useState(4)
  const [mode, setMode] = useState('blocking')
  const frames = useMemo(() => p2pFrames(p, mode), [p, mode])
  const pl = usePlayer(frames, [p, mode])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <div className="field"><span>Mode</span><Segmented value={mode} onChange={setMode} options={[['blocking', 'Blocking (Send/Recv)'], ['nonblocking', 'Non-blocking (Isend/Irecv)']]} /></div>
        <NumberInput label="Ranks" min={2} max={8} value={p} onChange={setP} />
      </div>
      <Controls player={pl} />
      <RankDiagram ranks={f.ranks} messages={f.messages} ring={p > 4} />
      <div className="stats"><Stat label="Steps for this mode" value={frames.length - 2} /><Stat label="Messages" value={2 * (p - 1)} /></div>
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p><b>Point-to-point</b> communication moves data between exactly two ranks. A message is described by its <i>envelope</i> — source, destination, <i>tag</i> and communicator — and a receive matches a message only when the envelope matches. <b>Blocking</b> calls (<code>MPI_Send</code>, <code>MPI_Recv</code>) return when the buffer is safe to use; <b>non-blocking</b> calls (<code>MPI_Isend</code>, <code>MPI_Irecv</code>) return immediately with a request that is completed later with <code>MPI_Wait</code>/<code>MPI_Test</code>/<code>MPI_Waitall</code>.</p>}
      concepts={[['Message matching', 'Recv(source, tag) matches a Send with the same envelope (wildcards: MPI_ANY_SOURCE/TAG).'], ['Blocking', 'Simple; the call waits.'], ['Non-blocking', 'Overlap communication and computation.'], ['Request completion', 'MPI_Wait / MPI_Waitall before reusing buffers.']]}
      simulation={sim}
      execution={<ExecutionPanel program="mpi_p2p" initialVariant="blocking" />}
      code={<Code>{`MPI_Request req[2];
MPI_Isend(out, n, MPI_INT, dest, tag, MPI_COMM_WORLD, &req[0]);
MPI_Irecv(in,  n, MPI_INT, src,  tag, MPI_COMM_WORLD, &req[1]);
do_other_work();                       // overlap
MPI_Waitall(2, req, MPI_STATUSES_IGNORE);`}</Code>}
    />
  )
}

/* ---------- Module 11: Collectives ---------- */

export function collFrames(p, op) {
  const fr = []
  const arr = Array.from({ length: p }, (_, i) => i + 1)
  const R = (fn) => Array.from({ length: p }, (_, i) => fn(i))
  if (op === 'bcast') {
    const has = Array(p).fill(false); has[0] = true
    fr.push({ ranks: R((i) => ({ data: has[i] ? 'v=42' : '?', state: has[i] ? 'ready' : '' })), msg: 'MPI_Bcast: the root (rank 0) has value 42; every rank must receive a copy.', event: 'root holds 42' })
    for (let d = 1, s = 1; d < p; d *= 2, s++) {
      const msgs = []
      for (let i = 0; i < d && i + d < p; i++) if (has[i]) msgs.push({ from: i, to: i + d, label: '42' })
      msgs.forEach((m) => { has[m.to] = true })
      fr.push({ ranks: R((i) => ({ data: has[i] ? 'v=42' : '?', state: has[i] ? 'ready' : '' })), messages: msgs, msg: `Tree step ${s}: every rank that has the value forwards it. Copies double each step → ⌈log₂ ${p}⌉ = ${Math.ceil(Math.log2(p))} steps.`, event: `step ${s}: ${msgs.length} message(s)` })
    }
  } else if (op === 'scatter') {
    fr.push({ ranks: R((i) => ({ data: i === 0 ? `[${arr.join(',')}]` : '?' })), msg: `MPI_Scatter: the root splits an array of ${p} blocks and sends block i to rank i.`, event: 'root holds full array' })
    fr.push({ ranks: R((i) => ({ data: `[${arr[i]}]`, state: 'ready' })), messages: R((i) => i).filter((i) => i).map((i) => ({ from: 0, to: i, label: `[${arr[i]}]` })), msg: 'Each rank now holds only its own piece of the data.', event: `${p - 1} blocks sent` })
  } else if (op === 'gather') {
    fr.push({ ranks: R((i) => ({ data: `[${arr[i] * 10}]`, state: 'ready' })), msg: 'MPI_Gather: each rank holds one block of results.', event: 'local results ready' })
    fr.push({ ranks: R((i) => ({ data: i === 0 ? `[${arr.map((x) => x * 10).join(',')}]` : `[${arr[i] * 10}]`, state: i === 0 ? 'done' : 'ready' })), messages: R((i) => i).filter((i) => i).map((i) => ({ from: i, to: 0, label: `[${arr[i] * 10}]` })), msg: 'The root receives all blocks and stores them in rank order.', event: 'root gathered all blocks' })
  } else if (op === 'reduce') {
    const val = arr.slice()
    fr.push({ ranks: R((i) => ({ data: `x=${val[i]}` })), msg: `MPI_Reduce(MPI_SUM): combine one value from every rank into a single result at the root. Expected ${arr.reduce((a, b) => a + b)}.`, event: 'local values ready' })
    for (let d = 1, s = 1; d < p; d *= 2, s++) {
      const msgs = []
      for (let i = 0; i + d < p; i += 2 * d) { msgs.push({ from: i + d, to: i, label: `+${val[i + d]}` }); val[i] += val[i + d] }
      fr.push({ ranks: R((i) => ({ data: i % (2 * d) === 0 ? `Σ=${val[i]}` : '—', state: i % (2 * d) === 0 ? 'ready' : 'done' })), messages: msgs, msg: `Reduction tree step ${s}: partners add their partial sums.`, event: `step ${s}: ${msgs.length} partial sum(s) combined` })
    }
    fr.push({ ranks: R((i) => ({ data: i === 0 ? `Σ=${val[0]}` : '—', state: i === 0 ? 'done' : '' })), msg: `Root has the total ${val[0]} after ${Math.ceil(Math.log2(p))} steps instead of ${p - 1}.`, event: `result ${val[0]}`, level: 'ok' })
  } else if (op === 'barrier') {
    const arrive = [2, 0, 3, 1, 4, 6, 5, 7].filter((i) => i < p)
    const at = Array(p).fill(false)
    fr.push({ ranks: R(() => ({ label: 'working' })), msg: 'MPI_Barrier: no rank may continue until every rank has reached the barrier.', event: 'all ranks working' })
    arrive.forEach((r, k) => {
      at[r] = true
      fr.push({ ranks: R((i) => ({ label: at[i] ? 'waiting' : 'working', state: at[i] ? 'blocked' : '' })), msg: `Rank ${r} reaches the barrier and waits (${k + 1}/${p} arrived).`, event: `rank ${r} arrived` })
    })
    fr.push({ ranks: R(() => ({ label: 'released', state: 'done' })), msg: 'The last rank arrived: all ranks are released together.', event: 'barrier released', level: 'ok' })
  }
  return fr
}

export function CollectiveModule({ mod }) {
  const [p, setP] = useState(8)
  const [op, setOp] = useState('bcast')
  const frames = useMemo(() => collFrames(p, op), [p, op])
  const pl = usePlayer(frames, [p, op])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <div className="field"><span>Operation</span><Segmented value={op} onChange={setOp} options={[['bcast', 'Broadcast'], ['scatter', 'Scatter'], ['gather', 'Gather'], ['reduce', 'Reduce'], ['barrier', 'Barrier']]} /></div>
        <NumberInput label="Ranks" min={2} max={8} value={p} onChange={setP} />
      </div>
      <Controls player={pl} />
      <RankDiagram ranks={f.ranks} messages={f.messages} ring height={360} />
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p><b>Collective operations</b> involve every rank in a communicator. They express common patterns in one call and are implemented efficiently (often with trees), so they are usually faster than hand-written loops of sends and receives.</p>}
      concepts={[['MPI_Bcast', 'One → all: copy root data to everyone.'], ['MPI_Scatter', 'One → all: distribute different blocks.'], ['MPI_Gather', 'All → one: collect blocks at root.'], ['MPI_Reduce', 'All → one: combine with an operator (SUM, MAX…).'], ['MPI_Barrier', 'Synchronize all ranks.']]}
      simulation={sim}
      execution={<ExecutionPanel program="mpi_collective" initialVariant="all" />}
      code={<Code>{`MPI_Bcast(&value, 1, MPI_INT, 0, MPI_COMM_WORLD);
MPI_Scatter(full, per, MPI_INT, part, per, MPI_INT, 0, MPI_COMM_WORLD);
MPI_Gather(part, per, MPI_INT, full, per, MPI_INT, 0, MPI_COMM_WORLD);
MPI_Reduce(&local, &total, 1, MPI_LONG, MPI_SUM, 0, MPI_COMM_WORLD);
MPI_Barrier(MPI_COMM_WORLD);`}</Code>}
    />
  )
}

/* ---------- Module 12: Ring ---------- */

export function ringFrames(p, laps) {
  const fr = [{ ranks: Array.from({ length: p }, (_, i) => ({ data: i === 0 ? 'token=0' : '', label: `→ ${(i + 1) % p}` })), msg: `${p} ranks in a logical ring: rank i receives from (i-1+P)%P and sends to (i+1)%P. Each rank adds its rank number to the token.`, event: 'ring formed' }]
  let token = 0
  for (let lap = 0; lap < laps; lap++) {
    for (let h = 0; h < p; h++) {
      const from = h, to = (h + 1) % p
      token += from
      fr.push({ ranks: Array.from({ length: p }, (_, i) => ({ data: i === to ? `token=${token}` : '', state: i === to ? 'ready' : i === from ? 'done' : '', label: i === from ? 'MPI_Send' : i === to ? 'MPI_Recv' : 'waiting' })),
        messages: [{ from, to, label: `${token}` }], msg: `Lap ${lap + 1}: rank ${from} adds ${from} and sends the token (${token}) to rank ${to}.`, event: `${from} → ${to}: token ${token}` })
    }
  }
  const expect = (laps * p * (p - 1)) / 2
  fr.push({ ...fr[fr.length - 1], messages: [], msg: `After ${laps} lap(s) rank 0 holds ${token} = laps × (0+1+…+${p - 1}) = ${expect}. ${laps * p} messages were sent.`, event: 'token verified', level: token === expect ? 'ok' : 'bad' })
  return fr
}

export function RingModule({ mod }) {
  const [p, setP] = useState(6)
  const [laps, setLaps] = useState(1)
  const frames = useMemo(() => ringFrames(p, laps), [p, laps])
  const pl = usePlayer(frames, [p, laps])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <NumberInput label="Ranks" min={2} max={8} value={p} onChange={setP} />
        <NumberInput label="Laps" min={1} max={3} value={laps} onChange={setLaps} />
      </div>
      <Controls player={pl} />
      <RankDiagram ranks={f.ranks} messages={f.messages} ring height={360} />
      <Narration frames={frames} i={pl.i} />
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>In <b>ring communication</b> processes form a logical circle. Each rank receives from its predecessor and sends to its successor. Rings are used for token passing, pipelined algorithms and ring-allreduce. Rank 0 starts the token so that a receive is always waiting for the message that arrives — otherwise every rank would block in <code>MPI_Recv</code>.</p>}
      concepts={[['Successor', '(rank + 1) % size'], ['Predecessor', '(rank − 1 + size) % size'], ['Latency', 'One lap = size sequential messages.'], ['Starting rule', 'Rank 0 sends first; others receive first.']]}
      simulation={sim}
      execution={<ExecutionPanel program="mpi_ring" />}
      code={<Code>{`int next = (rank + 1) % size, prev = (rank - 1 + size) % size;
if (rank == 0) { MPI_Send(&token, 1, MPI_LONG, next, 0, comm);
                 MPI_Recv(&token, 1, MPI_LONG, prev, 0, comm, MPI_STATUS_IGNORE); }
else           { MPI_Recv(&token, 1, MPI_LONG, prev, 0, comm, MPI_STATUS_IGNORE);
                 token += rank;
                 MPI_Send(&token, 1, MPI_LONG, next, 0, comm); }`}</Code>}
    />
  )
}

/* ---------- Module 13: Deadlock ---------- */

export function deadlockFrames(variant) {
  const R = (a, b) => [a, b]
  const fr = []
  if (variant === 'deadlock') {
    fr.push({ ranks: R({ label: 'start' }, { label: 'start' }), msg: 'Both ranks want to exchange a large message with each other. Both call MPI_Ssend (synchronous send) first.', event: 'both ranks start' })
    fr.push({ ranks: R({ label: 'MPI_Ssend → 1', state: 'blocked' }, { label: 'MPI_Ssend → 0', state: 'blocked' }), messages: [{ from: 0, to: 1, label: 'waiting for Recv', kind: 'flight' }, { from: 1, to: 0, label: 'waiting for Recv', kind: 'flight' }], msg: 'Each send can only complete when the partner posts a matching receive…', event: 'rank 0 blocked in send; rank 1 blocked in send', level: 'warn' })
    fr.push({ ranks: R({ label: 'BLOCKED forever', state: 'blocked' }, { label: 'BLOCKED forever', state: 'blocked' }), waitFor: [{ from: 0, to: 1, label: 'waits for' }, { from: 1, to: 0, label: 'waits for' }], msg: '…but neither rank ever reaches its MPI_Recv. The wait-for graph has a cycle 0 → 1 → 0: DEADLOCK. (The backend kills such a job with a timeout.)', event: 'DEADLOCK: circular wait detected', level: 'bad' })
  } else if (variant === 'ordered') {
    fr.push({ ranks: R({ label: 'MPI_Ssend → 1', state: 'blocked' }, { label: 'MPI_Recv ← 0', state: 'waiting' }), messages: [{ from: 0, to: 1, label: 'data 0' }], msg: 'Fix 1 — order the calls: even ranks send first, odd ranks receive first.', event: 'rank 0 sends, rank 1 receives' })
    fr.push({ ranks: R({ label: 'MPI_Recv ← 1', state: 'waiting' }, { label: 'MPI_Ssend → 0', state: 'blocked' }), messages: [{ from: 1, to: 0, label: 'data 1' }], msg: 'Then they swap roles. There is no cycle because one side is always ready to receive.', event: 'rank 1 sends, rank 0 receives' })
  } else if (variant === 'nonblocking') {
    fr.push({ ranks: R({ label: 'Irecv + Isend' }, { label: 'Irecv + Isend' }), messages: [{ from: 0, to: 1, label: 'data 0', kind: 'flight' }, { from: 1, to: 0, label: 'data 1', kind: 'flight' }], msg: 'Fix 2 — non-blocking: each rank posts MPI_Irecv and MPI_Isend; both return immediately so the receives are already posted.', event: 'requests posted on both ranks' })
    fr.push({ ranks: R({ label: 'MPI_Waitall ✓', state: 'done' }, { label: 'MPI_Waitall ✓', state: 'done' }), msg: 'MPI_Waitall completes both requests on each side.', event: 'requests complete' })
  } else {
    fr.push({ ranks: R({ label: 'MPI_Sendrecv' }, { label: 'MPI_Sendrecv' }), messages: [{ from: 0, to: 1, label: 'data 0' }, { from: 1, to: 0, label: 'data 1' }], msg: 'Fix 3 — MPI_Sendrecv performs the send and the receive together; the library guarantees it cannot deadlock with a matching Sendrecv.', event: 'combined exchange' })
  }
  if (variant !== 'deadlock') fr.push({ ranks: R({ label: 'done', state: 'done', data: 'got 1' }, { label: 'done', state: 'done', data: 'got 0' }), msg: 'Both ranks received their partner\'s data. No deadlock.', event: 'exchange complete', level: 'ok' })
  return fr
}

export function DeadlockModule({ mod }) {
  const [variant, setVariant] = useState('deadlock')
  const frames = useMemo(() => deadlockFrames(variant), [variant])
  const pl = usePlayer(frames, [variant])
  const f = pl.frame
  const sim = (
    <>
      <div className="form-row">
        <div className="field"><span>Scenario</span><Segmented value={variant} onChange={setVariant} options={[['deadlock', '✖ Both send first'], ['ordered', 'Fix: ordering'], ['nonblocking', 'Fix: non-blocking'], ['sendrecv', 'Fix: Sendrecv']]} /></div>
      </div>
      <Controls player={pl} />
      <RankDiagram ranks={f.ranks} messages={f.messages} waitFor={f.waitFor} height={260} />
      <Narration frames={frames} i={pl.i} />
      <Callout tone="warn" title="Why small messages sometimes 'work':">MPI_Send may buffer small messages internally (eager protocol) and return early, hiding the bug. With large messages or MPI_Ssend it blocks until the receive is posted — so correct programs must not depend on buffering.</Callout>
    </>
  )
  return (
    <ModulePage mod={mod}
      intro={<p>A <b>deadlock</b> happens when processes wait for each other in a cycle so none can proceed. In MPI the classic case is two ranks that both call a blocking send to each other before either calls receive. It is avoided by <b>ordering</b> communication (one side receives first), using <b>non-blocking</b> calls, or using <b>MPI_Sendrecv</b>.</p>}
      concepts={[['Circular wait', 'Rank 0 waits for 1 while 1 waits for 0.'], ['Ordering', 'Break symmetry: even send / odd receive first.'], ['Non-blocking', 'Post Irecv before waiting on anything.'], ['MPI_Sendrecv', 'Safe combined exchange.']]}
      simulation={sim}
      execution={<ExecutionPanel program="mpi_deadlock" initialVariant="deadlock" note="The 'deadlock' variant really hangs: the backend stops it after a short timeout and reports it. The other variants complete." />}
    />
  )
}
