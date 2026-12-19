/* Module 12: MPI ring communication.
 * usage: mpirun -np P mpi_ring <laps>
 * Rank 0 starts a token; every rank receives from (rank-1) and sends to (rank+1) mod P,
 * adding its rank to the token. After each lap the token returns to rank 0. */
#include "common.h"
#include <mpi.h>

int main(int argc, char **argv) {
    MPI_Init(&argc, &argv);
    int rank, size;
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &size);
    int laps = (int)arg_long(argc, argv, 1, 3);
    if (laps < 1 || laps > 100000) { if (!rank) fprintf(stderr, "invalid laps\n"); MPI_Abort(MPI_COMM_WORLD, 2); }
    int next = (rank + 1) % size, prev = (rank - 1 + size) % size;
    long token = 0;
    MPI_Barrier(MPI_COMM_WORLD);
    double t0 = MPI_Wtime();
    for (int lap = 0; lap < laps; lap++) {
        if (rank == 0) {
            token += rank;
            MPI_Send(&token, 1, MPI_LONG, next, lap, MPI_COMM_WORLD);
            MPI_Recv(&token, 1, MPI_LONG, prev, lap, MPI_COMM_WORLD, MPI_STATUS_IGNORE);
            if (lap < 3) printf("rank 0: lap %d complete, token = %ld\n", lap + 1, token);
        } else {
            MPI_Recv(&token, 1, MPI_LONG, prev, lap, MPI_COMM_WORLD, MPI_STATUS_IGNORE);
            if (lap == 0) printf("rank %d: received token %ld from %d, passing to %d\n", rank, token, prev, next);
            token += rank;
            MPI_Send(&token, 1, MPI_LONG, next, lap, MPI_COMM_WORLD);
        }
    }
    double ms = (MPI_Wtime() - t0) * 1000.0;
    fflush(stdout);
    MPI_Barrier(MPI_COMM_WORLD);
    if (rank == 0) {
        long expect = (long)laps * size * (size - 1) / 2;
        printf("Final token %ld (expected %ld), %d messages, %.4f ms per hop\n", token, expect, laps * size, ms / (laps * size));
        printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"messages\":%d,\"token\":%ld,\"correct\":%s}\n",
               ms, size, laps * size, token, token == expect ? "true" : "false");
    }
    MPI_Finalize();
    return 0;
}
