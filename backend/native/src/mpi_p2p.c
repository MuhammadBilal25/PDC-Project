/* Module 9/10: MPI point-to-point communication.
 * usage: mpirun -np P mpi_p2p <blocking|nonblocking> <message_ints>
 * Rank 0 sends a message (tag = destination) to every other rank; each rank
 * doubles the values and sends them back. Rank 0 checks the replies. */
#include "common.h"
#include <mpi.h>

int main(int argc, char **argv) {
    MPI_Init(&argc, &argv);
    int rank, size;
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &size);
    const char *variant = arg_str(argc, argv, 1, "blocking");
    int count = (int)arg_long(argc, argv, 2, 1000);
    int nb = !strcmp(variant, "nonblocking");
    if (count < 1 || count > 10000000) { if (!rank) fprintf(stderr, "invalid count\n"); MPI_Abort(MPI_COMM_WORLD, 2); }
    if (size < 2) { if (!rank) fprintf(stderr, "need at least 2 ranks\n"); MPI_Abort(MPI_COMM_WORLD, 2); }

    int *msg = malloc(sizeof(int) * count);
    MPI_Barrier(MPI_COMM_WORLD);
    double t0 = MPI_Wtime();
    int ok = 1;

    if (rank == 0) {
        int **out = malloc(sizeof(int *) * size), **in = malloc(sizeof(int *) * size);
        MPI_Request *reqs = malloc(sizeof(MPI_Request) * 2 * size);
        int nreq = 0;
        for (int r = 1; r < size; r++) {
            out[r] = malloc(sizeof(int) * count); in[r] = malloc(sizeof(int) * count);
            for (int i = 0; i < count; i++) out[r][i] = r * 1000 + i;
            if (nb) {
                MPI_Isend(out[r], count, MPI_INT, r, r, MPI_COMM_WORLD, &reqs[nreq++]);
                MPI_Irecv(in[r], count, MPI_INT, r, 100 + r, MPI_COMM_WORLD, &reqs[nreq++]);
                printf("rank 0: MPI_Isend/MPI_Irecv posted for rank %d (returns immediately)\n", r);
            } else {
                MPI_Send(out[r], count, MPI_INT, r, r, MPI_COMM_WORLD);
                MPI_Recv(in[r], count, MPI_INT, r, 100 + r, MPI_COMM_WORLD, MPI_STATUS_IGNORE);
                printf("rank 0: MPI_Send to %d and MPI_Recv reply completed\n", r);
            }
        }
        if (nb) {
            printf("rank 0: overlapping computation while %d requests are in flight...\n", nreq);
            MPI_Waitall(nreq, reqs, MPI_STATUSES_IGNORE);
            printf("rank 0: MPI_Waitall - all requests complete\n");
        }
        for (int r = 1; r < size; r++)
            for (int i = 0; i < count; i++) if (in[r][i] != 2 * out[r][i]) ok = 0;
    } else {
        MPI_Status st;
        if (nb) {
            MPI_Request rq;
            MPI_Irecv(msg, count, MPI_INT, 0, rank, MPI_COMM_WORLD, &rq);
            MPI_Wait(&rq, &st);
        } else {
            MPI_Recv(msg, count, MPI_INT, 0, rank, MPI_COMM_WORLD, &st);
        }
        printf("rank %d: received %d ints from rank %d with tag %d (msg[0]=%d)\n", rank, count, st.MPI_SOURCE, st.MPI_TAG, msg[0]);
        for (int i = 0; i < count; i++) msg[i] *= 2;
        MPI_Send(msg, count, MPI_INT, 0, 100 + rank, MPI_COMM_WORLD);
    }
    double ms = (MPI_Wtime() - t0) * 1000.0;
    fflush(stdout);
    MPI_Barrier(MPI_COMM_WORLD);
    if (rank == 0)
        printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"messages\":%d,\"correct\":%s}\n", ms, size, 2 * (size - 1), ok ? "true" : "false");
    MPI_Finalize();
    return 0;
}
