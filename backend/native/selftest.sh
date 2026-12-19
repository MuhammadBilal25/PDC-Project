#!/bin/sh
# Builds every native program and runs each variant once (used by tests and CI).
set -e
cd "$(dirname "$0")"
make -s
R="mpirun --oversubscribe --allow-run-as-root --bind-to none"
export OMPI_ALLOW_RUN_AS_ROOT=1 OMPI_ALLOW_RUN_AS_ROOT_CONFIRM=1
for v in seq pthreads; do ./build/seqpar $v 200000 4 | tail -1; done
for v in seq pthreads openmp; do ./build/sort $v 500000 4 | tail -1; done
for v in unsafe mutex atomic; do ./build/race $v 1000000 4 | tail -1; done
for v in mutex semaphore; do ./build/semaphore $v 6 2 20 | tail -1; done
for v in semaphore condvar; do ./build/prodcons $v 3 2 4 20000 | tail -1; done
for v in seq reduction static dynamic guided; do ./build/omp_demo $v 100000 4 0 | tail -1; done
for v in seq pthreads openmp; do ./build/matmul $v 200 4 | tail -1; done
for v in static dynamic; do ./build/loadbal $v 64 4 80 | tail -1; done
for v in blocking nonblocking; do $R -np 4 ./build/mpi_p2p $v 1000 | tail -1; done
$R -np 4 ./build/mpi_collective all 4 | tail -1
$R -np 4 ./build/mpi_ring 3 | tail -1
for v in ordered nonblocking sendrecv; do $R -np 2 ./build/mpi_deadlock $v 100000 | tail -1; done
echo "deadlock (expect timeout):"; timeout 5 $R -np 2 ./build/mpi_deadlock deadlock 100000 | tail -1 || echo "timed out as expected"
$R -np 4 ./build/mpi_matmul 200 | tail -1
