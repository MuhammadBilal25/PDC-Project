/* Module 15 (MPI): distributed matrix multiplication with row-block distribution.
 * usage: mpirun -np P mpi_matmul <n>
 * Rank 0 scatters row blocks of A, broadcasts B, every rank computes its rows,
 * and rank 0 gathers C and verifies against a sequential product. */
#include "common.h"
#include <math.h>
#include <mpi.h>

int main(int argc, char **argv) {
    MPI_Init(&argc, &argv);
    int rank, size;
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &size);
    int n = (int)arg_long(argc, argv, 1, 400);
    if (n < 1 || n > 3000) { if (!rank) fprintf(stderr, "invalid n\n"); MPI_Abort(MPI_COMM_WORLD, 2); }

    int *counts = malloc(sizeof(int) * size), *displs = malloc(sizeof(int) * size);
    for (int r = 0; r < size; r++) {
        int lo = (int)((long)n * r / size), hi = (int)((long)n * (r + 1) / size);
        counts[r] = (hi - lo) * n; displs[r] = lo * n;
    }
    int myrows = counts[rank] / n;
    double *A = NULL, *C = NULL, *B = malloc(sizeof(double) * n * n);
    double *a = malloc(sizeof(double) * (myrows ? myrows : 1) * n), *c = malloc(sizeof(double) * (myrows ? myrows : 1) * n);
    if (rank == 0) {
        A = malloc(sizeof(double) * n * n); C = malloc(sizeof(double) * n * n);
        unsigned s = 7;
        for (long i = 0; i < (long)n * n; i++) { A[i] = lcg(&s) % 10; B[i] = lcg(&s) % 10; }
    }
    MPI_Barrier(MPI_COMM_WORLD);
    double t0 = MPI_Wtime();
    MPI_Scatterv(A, counts, displs, MPI_DOUBLE, a, counts[rank], MPI_DOUBLE, 0, MPI_COMM_WORLD);
    MPI_Bcast(B, n * n, MPI_DOUBLE, 0, MPI_COMM_WORLD);
    double tc = MPI_Wtime();
    for (int i = 0; i < myrows; i++) {
        for (int j = 0; j < n; j++) c[i * n + j] = 0;
        for (int k = 0; k < n; k++) { double v = a[i * n + k]; for (int j = 0; j < n; j++) c[i * n + j] += v * B[k * n + j]; }
    }
    double comp = (MPI_Wtime() - tc) * 1000.0;
    MPI_Gatherv(c, counts[rank], MPI_DOUBLE, C, counts, displs, MPI_DOUBLE, 0, MPI_COMM_WORLD);
    double ms = (MPI_Wtime() - t0) * 1000.0;
    printf("rank %d: computed %d rows in %.2f ms\n", rank, myrows, comp);
    fflush(stdout);
    MPI_Barrier(MPI_COMM_WORLD);
    if (rank == 0) {
        double maxdiff = 0;
        for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) {
            double s = 0; for (int k = 0; k < n; k++) s += A[(long)i * n + k] * B[(long)k * n + j];
            double d = fabs(s - C[(long)i * n + j]); if (d > maxdiff) maxdiff = d;
        }
        printf("Max difference vs sequential: %g\n", maxdiff);
        printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"correct\":%s}\n", ms, size, maxdiff < 1e-9 ? "true" : "false");
    }
    MPI_Finalize();
    return 0;
}
