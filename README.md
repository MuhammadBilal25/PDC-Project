# ParallelLab: Online Parallel Algorithm Simulator

ParallelLab is a web platform for learning, visualizing and experimenting with parallel and distributed algorithms. It implements the scope document *Online Parallel Algorithm Simulator*: 16 core modules on threads, synchronization, OpenMP and MPI. Every module can be used in three ways:

* **Simulate** (Simulation Mode) runs in the browser. It animates each step of the algorithm: thread states, task allocation, message flow, buffer contents and synchronization events.
* **Run** (Actual Execution Mode) runs on the server. The FastAPI backend compiles and runs a predefined C program (Pthreads, OpenMP or Open MPI) with validated parameters and a timeout. It returns the program's output, the measured runtime and a correctness check. Speedup and efficiency are calculated from measured times.
* **Code** shows the key lines of the C implementation.

```
Browser ──► React (Vite) ──► FastAPI ──► gcc / mpicc ──► predefined C programs (Pthreads · OpenMP · Open MPI)
                ▲                 │
                └── charts ◄──────┴── JSON result: output · runtime · correctness · speedup · efficiency → SQLite history
```

## The interface

The app uses a dark "control room" look by default. **Projector mode** (button in the header) switches to a high-contrast light theme for classrooms; the choice is remembered.

| Page | What it shows |
|------|---------------|
| **Overview** | Live data from the backend: the latest speedup benchmark, toolchain health, the last run, a speedup chart, a race-condition trace and an MPI ring you can step through. |
| **Modules** | All 16 modules grouped by topic, with search (`Ctrl K` from anywhere) and a Pthreads / OpenMP / Open MPI filter. |
| **Module page** | Simulate / Run / Code. **New run** in the header opens Race Conditions straight in Run mode. Load Balancing draws an 8-core 3D chip whose towers are each thread's busy time, from the simulation and from measured runs. |
| **Speedup** | Module 16, Performance Analysis: Amdahl's law and a speedup benchmark over several worker counts. |
| **History** | Every saved run and benchmark (SQLite), filterable, with readable results. |
| **About** | The race-condition result in one line ("N updates vanished"), from real runs that you can repeat on the backend, plus the stack and safety limits. |

The layout adapts to phones: the side menu becomes a tab row.

## Modules

| # | Module | Simulation | Actual execution program |
|---|--------|-----------|---------------------------|
| 1 | Sequential vs. Parallel Execution | decomposition → distribution → collection, Gantt timeline | `seqpar` (seq / pthreads) + benchmark |
| 2 | Threads and Processes | shared address space vs private memory + messages | `seqpar`, `mpi_collective` |
| 3 | Parallel Sorting | split, concurrent local sort, merge tree | `sort` (seq / pthreads / openmp) + benchmark |
| 4 | Race Conditions | read-modify-write interleaving, lost updates | `race` (unsafe / mutex / atomic) |
| 5 | Mutexes and Semaphores | critical section, wait queue, permits | `semaphore` (mutex / semaphore) |
| 6 | Producer–Consumer | bounded buffer, full/empty blocking | `prodcons` (semaphore / condvar) |
| 7 | OpenMP | parallel for, reduction, static/dynamic/guided | `omp` + benchmark |
| 8 | Pthreads | create / join with highlighted code | `seqpar`, `race` |
| 9 | MPI and Open MPI | SPMD ranks, Init/rank/size/Send/Finalize | `mpi_collective`, `mpi_matmul` |
| 10 | MPI Point-to-Point | blocking vs non-blocking, message matching | `mpi_p2p` |
| 11 | MPI Collectives | bcast / scatter / gather / reduce / barrier | `mpi_collective` |
| 12 | MPI Ring | token passing | `mpi_ring` |
| 13 | Deadlock | send/send cycle; fixes: ordering, non-blocking, Sendrecv | `mpi_deadlock` (the deadlock is stopped by the timeout) |
| 14 | Load Balancing and Scheduling | static vs dynamic Gantt, 3D chip of busy time, idle time, imbalance | `loadbal` |
| 15 | Parallel Matrix Multiplication | row / cyclic / column / 2-D block ownership | `matmul` (seq / pthreads / openmp), `mpi_matmul` + benchmark |
| 16 | Performance Analysis | Amdahl's law with overhead | benchmark of any experiment + history |

## Running it

The simulations work anywhere. **Run** mode needs gcc, OpenMP and Open MPI, which means Linux. On Windows, run the backend inside WSL (Ubuntu) and the frontend on Windows, as below.

### Windows with WSL (recommended), from the VS Code terminal

Open the project folder in VS Code and open a terminal (`` Ctrl ` ``). All commands start in the project folder. The `wsl -d Ubuntu -- …` commands run inside Ubuntu, in the same folder.

**One-time setup**

1. Install the tools on Windows: [Node.js](https://nodejs.org) 18 or newer, and WSL with Ubuntu:
   ```powershell
   wsl --install -d Ubuntu
   ```
   Restart if Windows asks. The first time Ubuntu opens, it asks you to create a Linux username and password.
2. Install the C toolchain inside Ubuntu (it asks for your Linux password):
   ```powershell
   wsl -d Ubuntu -- bash -c "sudo apt-get update && sudo apt-get install -y build-essential openmpi-bin libopenmpi-dev python3-venv python3-pip"
   ```
3. Create the backend's Python environment inside Ubuntu:
   ```powershell
   wsl -d Ubuntu -- bash -c "cd backend && python3 -m venv .venv-linux && .venv-linux/bin/pip install -r requirements.txt"
   ```
4. Install the frontend packages:
   ```powershell
   cd frontend; npm install; cd ..
   ```

**Every time**

1. Terminal 1, the backend (leave it running):
   ```powershell
   wsl -d Ubuntu -- bash -c "cd backend && .venv-linux/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000"
   ```
   Wait for `Uvicorn running on http://127.0.0.1:8000`.
2. Terminal 2 (the **+** or split button in the terminal panel), the frontend:
   ```powershell
   cd frontend; npm run dev
   ```
3. Open the address Vite prints, usually http://localhost:5173 (Vite picks the next free port if 5173 is taken). The header should say **backend · wsl2 · N cpu** with a green dot.
4. To stop, press `Ctrl C` in each terminal.

**One server instead of two:** build the frontend once with `cd frontend; npm run build`, then start only the backend command above and open http://localhost:8000. FastAPI serves the built app and the API together. Rebuild after changing frontend code.

### Linux (or inside WSL only)

```
sudo apt install build-essential openmpi-bin libopenmpi-dev python3-venv python3-pip nodejs npm
cd frontend && npm install && npm run build && cd ..
cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Open http://localhost:8000.

### Windows without WSL (simulations only)

Without gcc and Open MPI the backend still starts and every simulation works; **Run** reports that the toolchain is missing.
```powershell
cd backend; pip install -r requirements.txt; uvicorn app.main:app --port 8000
```
In a second terminal: `cd frontend; npm install; npm run dev`.

## Tests

| What | Command (from the project folder) |
|------|-----------------------------------|
| Frontend simulations (Vitest, 14 tests) | `cd frontend; npx vitest run` |
| Backend API (pytest, 12 tests) | `wsl -d Ubuntu -- bash -c "cd backend && .venv-linux/bin/python -m pytest -q"` |
| Build every C program, run every variant, then the backend tests | `wsl -d Ubuntu -- bash backend/native/wsl_check.sh` |

The execution tests are skipped when gcc or Open MPI is missing. See [docs/TEST_CASES.md](docs/TEST_CASES.md) for details and recorded results.

### Native programs by hand
```
cd backend/native && make && ./selftest.sh
mpirun -np 4 ./build/mpi_ring 3
```

## Troubleshooting

* **"backend offline" in the header:** the backend terminal is not running, or it is still starting. Start it and click the pill to retry.
* **Run says the toolchain is missing:** the backend is running on Windows, not in WSL. Start it with the `wsl -d Ubuntu -- …` command.
* **Port already in use:** Vite moves to the next free port by itself; read the address it prints. If another dev server already uses 5173, pick a port yourself: `npm run dev -- --port 5180`. For the backend, stop the other program on port 8000 or change `--port` in the backend command and in `frontend/vite.config.js`.
* **Fonts look plain:** the Geist fonts load from Google Fonts; without internet the app uses system fonts.

## API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health` | toolchain detection (gcc, Open MPI), CPU info |
| GET | `/api/programs` | whitelisted programs, variants and parameter ranges |
| POST | `/api/run` | `{program, variant, params}` → output, `time_ms`, correctness |
| POST | `/api/benchmark` | baseline vs parallel over several worker counts → speedup, efficiency |
| GET/DELETE | `/api/history` | SQLite experiment history |

Every native program prints its normal output and then one final line, `@@RESULT {json}`, which the backend parses. The Open MPI version is read from `ompi_info`, because `mpirun --version` prints a help-file error on some builds (for example Ubuntu 26.04).

## Security and reliability (scope section 9)
* Users cannot upload or run their own code. Only programs in `backend/app/catalog.py` can run, and only with whitelisted variants and range-checked integer parameters.
* Each run has a timeout (30 s by default, 6 s for the deadlock demo) and the backend kills the whole process group. Output is capped at 64 KB, and only one job runs at a time (`PL_MAX_JOBS`).
* Run the server as an ordinary (non-root) user.

## Performance metrics
* Speedup = T<sub>sequential</sub> / T<sub>parallel</sub>, and Efficiency = Speedup / workers.
* The program measures the timed region itself, so process start-up time is not included. The benchmark uses the median of 1–5 repeats.
* Every result records the platform, CPU count, compiler and MPI version. Results depend on the machine and its load. WSL and virtual machines may give lower timings than bare-metal Linux.

## Project layout
```
backend/
  app/main.py              FastAPI endpoints, benchmark logic
  app/catalog.py           whitelist and input validation
  app/runner.py            compile-on-demand, timeouts, result parsing, toolchain detection
  app/db.py                SQLite history
  native/src/*.c           Pthreads / OpenMP / MPI programs
  native/Makefile, selftest.sh, wsl_check.sh
  tests/                   pytest API tests
frontend/
  src/App.jsx              app shell: header, side menu, routes
  src/theme.jsx            dark / projector theme
  src/styles.css           design tokens for both themes and all components
  src/components/          Overview, Modules / History / About pages, module page, 3D chip, player, run panels, charts
  src/modules/*.jsx        one simulation per topic
  src/sim.js               scheduling, Amdahl, race trace, chip geometry and other pure helpers (unit-tested)
docs/                      test cases
```

## Limitations (scope section 10)
MPI runs as several processes on one machine (`--oversubscribe`). It does not run across a cluster of physical computers. Arbitrary user code is not supported.
