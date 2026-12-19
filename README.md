# ParallelLab: Online Parallel Algorithm Simulator

ParallelLab is a web platform for learning, visualizing and experimenting with parallel and distributed algorithms. It implements the scope document *Online Parallel Algorithm Simulator*: 16 core modules plus the optional GPU/CUDA extension. Each module has two modes:

* **Simulation Mode** runs in the browser. It animates each step of the algorithm: thread states, task allocation, message flow, buffer contents and synchronization events.
* **Actual Execution Mode** runs on the server. The FastAPI backend compiles and runs a predefined C program (Pthreads, OpenMP or Open MPI) with validated parameters and a timeout. It returns the program's output, the measured runtime and a correctness check. Speedup and efficiency are calculated from measured times.

```
Browser ──► React (Vite) ──► FastAPI ──► gcc / mpicc ──► predefined C programs (Pthreads · OpenMP · Open MPI)
                ▲                 │
                └── Chart.js ◄────┴── JSON result: output · runtime · correctness · speedup · efficiency → SQLite history
```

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
| 14 | Load Balancing and Scheduling | static vs dynamic Gantt, idle time, imbalance | `loadbal` |
| 15 | Parallel Matrix Multiplication | row / cyclic / column / 2-D block ownership | `matmul` (seq / pthreads / openmp), `mpi_matmul` + benchmark |
| 16 | Performance Analysis | Amdahl's law with overhead | benchmark of any experiment + history |
| 17 | GPU / CUDA (optional) | grid / block / thread indexing | `vector_add.cu` (only if `nvcc` and an NVIDIA GPU are present) |

## Running it

### Linux or WSL (simulations and real execution)

Install the toolchain once (Ubuntu / WSL Ubuntu):
```
sudo apt install build-essential openmpi-bin libopenmpi-dev python3-pip nodejs npm
```
Build the frontend, then start the backend. FastAPI serves the built app and the API together:
```
cd frontend && npm install && npm run build && cd ..
cd backend && pip install -r requirements.txt && uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Open http://localhost:8000. Run the tests with `cd backend && python3 -m pytest -q`.

### Windows only (simulations)

Without gcc and Open MPI, the backend still starts, and every simulation works. Actual Execution Mode reports that the toolchain is missing.
```powershell
cd backend; pip install -r requirements.txt; uvicorn app.main:app --port 8000
```
In a second terminal:
```powershell
cd frontend; npm install; npm run dev
```
Open http://localhost:5173.

### Native programs by hand
```
cd backend/native && make && ./selftest.sh
mpirun -np 4 ./build/mpi_ring 3
```

## API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health` | toolchain detection (gcc, Open MPI, nvcc), CPU info |
| GET | `/api/programs` | whitelisted programs, variants and parameter ranges |
| POST | `/api/run` | `{program, variant, params}` → output, `time_ms`, correctness |
| POST | `/api/benchmark` | baseline vs parallel over several worker counts → speedup, efficiency |
| GET/DELETE | `/api/history` | SQLite experiment history |

Every native program prints its normal output and then one final line, `@@RESULT {json}`, which the backend parses.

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
  app/main.py        FastAPI endpoints, benchmark logic
  app/catalog.py     whitelist and input validation
  app/runner.py      compile-on-demand, timeouts, result parsing
  app/db.py          SQLite history
  native/src/*.c     Pthreads / OpenMP / MPI programs (+ vector_add.cu)
  native/Makefile, selftest.sh
  tests/             pytest API tests
frontend/
  src/modules/*.jsx  one simulation per topic
  src/components/    player, execution and benchmark panels, Chart.js charts
  src/sim.js         scheduling, Amdahl and other pure helpers (unit-tested)
docs/                test cases
```

## Limitations (scope section 10)
MPI runs as several processes on one machine (`--oversubscribe`). It does not run across a cluster of physical computers. CUDA is optional and needs NVIDIA hardware. Arbitrary user code is not supported.
