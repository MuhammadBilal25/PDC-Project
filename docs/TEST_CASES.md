# ParallelLab test cases

## Automated tests

| Suite | Command | What it covers |
|-------|---------|----------------|
| Frontend simulations (Vitest, 14 tests) | `cd frontend; npx vitest run` | Block splitting and schedulers run every task exactly once. Dynamic scheduling beats static on uneven work. Amdahl's law. The parallel merge sort output is sorted. The mutex race never loses an update and the unsafe one can. The semaphore never exceeds K threads. Producer–consumer consumes every item and respects the buffer size. The MPI reduce, bcast, ring and deadlock simulations give the expected results. Matrix multiplication covers every cell. The Overview race trace loses exactly one update unsafe and none with a mutex. The ring token after 3 laps on 4 ranks is 18, as in the real `mpi_ring` run. The 3D chip draws 8 cores and raises only the busy ones. |
| Backend API (pytest, 12 tests) | `cd backend; python -m pytest -q` | Health and catalog. Input validation rejects unknown programs, unknown variants, out-of-range numbers, injection strings and an odd MPI rank count for the deadlock demo. Execution tests check: sorting is correct, the mutex race loses no updates, benchmark speedup = T_seq/T_par and efficiency = S/p, the MPI ring token, and that the MPI deadlock times out while Sendrecv completes. |
| Native self-test | `cd backend/native; make; ./selftest.sh` | Builds every C program and runs every variant once. |

The execution tests are skipped automatically when gcc or Open MPI is missing, which is the case on Windows. Run them on Linux or WSL after installing the toolchain (see README):
`cd backend && python3 -m pytest -q`

On Windows, one command run from the project folder builds and self-tests every native program and runs all 12 backend tests in WSL Ubuntu:
`wsl -d Ubuntu -- bash backend/native/wsl_check.sh`

## Results recorded on 2026-12-09 (WSL2 Ubuntu, 8 logical CPUs, gcc 15.2, Open MPI 5.0.10)

* Backend tests: 12 passed. Frontend tests: 11 passed. Every native program variant ran and was correct.
* Race condition: unsafe lost 1,885,903 of 4,000,000 updates. Mutex and atomic lost 0.
* Load balancing (64 tasks, 4 threads): static had 147% imbalance (64.6 ms), dynamic had 1% (27.9 ms).
* Parallel merge sort, n = 2,000,000, Pthreads, median of 3 runs, sequential baseline 217.5 ms:

| Workers | Time (ms) | Speedup | Efficiency |
|---|---|---|---|
| 1 | 200.8 | 1.08 | 108% |
| 2 | 110.9 | 1.96 | 98% |
| 4 | 77.2 | 2.82 | 70% |
| 8 | 65.7 | 3.31 | 41% |

* MPI deadlock demo: the send/send version was stopped by the 6 s timeout. The ordered, non-blocking and Sendrecv versions completed.

## Manual test checklist (scope section 16, success criteria)

| # | Criterion | How to check |
|---|-----------|--------------|
| 1 | A student can select a topic and complete its visual demonstration | Dashboard → any module → Play until the last step |
| 2 | One algorithm compared sequentially and in parallel | Parallel Sorting → Actual Execution → "Run comparison" |
| 3 | A synchronization example shows the problem and the solution | Race Conditions: Unsynchronized vs With mutex (both modes) |
| 4 | An OpenMP example runs | OpenMP → Actual Execution → static / dynamic / guided |
| 5 | An Open MPI example runs with multiple ranks | MPI Ring / Collectives → Actual Execution with 4 ranks |
| 6 | Actual output and measured timing are reported | Every execution result shows the terminal output, the measured time and the environment |
| 7 | Documentation | README.md (setup, usage, limitations) and this file |
