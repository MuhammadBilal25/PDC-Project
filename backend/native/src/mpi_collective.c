/* Module 11: MPI collective communication - Bcast, Scatter, Gather, Reduce, Barrier.
 * usage: mpirun -np P mpi_collective <all|bcast|scatter|gather|reduce|barrier> <per_rank> */
#include "common.h"
#include <mpi.h>

int main(int argc, char **argv) {
    MPI_Init(&argc, &argv);
    int rank, size;
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &size);
    const char *op = arg_str(argc, argv, 1, "all");
    int per = (int)arg_long(argc, argv, 2, 4);
    if (per < 1 || per > 1000000) { if (!rank) fprintf(stderr, "invalid per_rank\n"); MPI_Abort(MPI_COMM_WORLD, 2); }
    int all = !strcmp(op, "all"), ok = 1;
    double t0 = MPI_Wtime();

    if (all || !strcmp(op, "bcast")) {
        int value = (rank == 0) ? 2026 : -1;
        MPI_Bcast(&value, 1, MPI_INT, 0, MPI_COMM_WORLD);
        printf("[Bcast]   rank %d now has value %d\n", rank, value);
        if (value != 2026) ok = 0;
    }
    int *full = NULL, *part = malloc(sizeof(int) * per);
    if (rank == 0) { full = malloc(sizeof(int) * per * size); for (int i = 0; i < per * size; i++) full[i] = i + 1; }
    if (all || !strcmp(op, "scatter") || !strcmp(op, "gather") || !strcmp(op, "reduce")) {
        MPI_Scatter(full, per, MPI_INT, part, per, MPI_INT, 0, MPI_COMM_WORLD);
        printf("[Scatter] rank %d received elements %d..%d\n", rank, part[0], part[per - 1]);
    }
    if (all || !strcmp(op, "gather")) {
        for (int i = 0; i < per; i++) part[i] *= 10;
        MPI_Gather(part, per, MPI_INT, full, per, MPI_INT, 0, MPI_COMM_WORLD);
        if (rank == 0) {
            for (int i = 0; i < per * size; i++) if (full[i] != (i + 1) * 10) ok = 0;
            printf("[Gather]  rank 0 collected %d elements (first %d, last %d)\n", per * size, full[0], full[per * size - 1]);
        }
        for (int i = 0; i < per; i++) part[i] /= 10;
    }
    if (all || !strcmp(op, "reduce")) {
        long local = 0, total = 0;
        for (int i = 0; i < per; i++) local += part[i];
        MPI_Reduce(&local, &total, 1, MPI_LONG, MPI_SUM, 0, MPI_COMM_WORLD);
        printf("[Reduce]  rank %d contributed partial sum %ld\n", rank, local);
        if (rank == 0) {
            long n = (long)per * size, expect = n * (n + 1) / 2;
            printf("[Reduce]  rank 0 total = %ld (expected %ld)\n", total, expect);
            if (total != expect) ok = 0;
        }
    }
    if (all || !strcmp(op, "barrier")) {
        printf("[Barrier] rank %d arrived\n", rank);
        MPI_Barrier(MPI_COMM_WORLD);
        printf("[Barrier] rank %d released\n", rank);
    }
    double ms = (MPI_Wtime() - t0) * 1000.0;
    MPI_Allreduce(MPI_IN_PLACE, &ok, 1, MPI_INT, MPI_LAND, MPI_COMM_WORLD);
    fflush(stdout);
    MPI_Barrier(MPI_COMM_WORLD);
    if (rank == 0) printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"correct\":%s}\n", ms, size, ok ? "true" : "false");
    MPI_Finalize();
    return 0;
}
