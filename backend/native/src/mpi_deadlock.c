/* Module 13: Deadlock demonstration and avoidance (run with an even number of ranks).
 * usage: mpirun -np P mpi_deadlock <deadlock|ordered|nonblocking|sendrecv> <message_ints>
 * Pairs (0,1), (2,3)... exchange large messages.
 *  deadlock    : both partners call blocking MPI_Ssend first -> each waits for a matching
 *                receive that is never posted. The backend timeout kills the job.
 *  ordered     : even ranks send then receive, odd ranks receive then send.
 *  nonblocking : MPI_Isend + MPI_Irecv + MPI_Waitall.
 *  sendrecv    : MPI_Sendrecv performs both operations safely. */
#include "common.h"
#include <mpi.h>

int main(int argc, char **argv) {
    MPI_Init(&argc, &argv);
    int rank, size;
    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &size);
    const char *v = arg_str(argc, argv, 1, "ordered");
    int count = (int)arg_long(argc, argv, 2, 100000);
    if (size % 2) { if (!rank) fprintf(stderr, "use an even number of ranks\n"); MPI_Abort(MPI_COMM_WORLD, 2); }
    if (count < 1 || count > 10000000) { if (!rank) fprintf(stderr, "invalid count\n"); MPI_Abort(MPI_COMM_WORLD, 2); }
    int partner = rank ^ 1;
    int *out = malloc(sizeof(int) * count), *in = malloc(sizeof(int) * count);
    for (int i = 0; i < count; i++) out[i] = rank;
    double t0 = MPI_Wtime();

    if (!strcmp(v, "deadlock")) {
        printf("rank %d: MPI_Ssend to %d (waiting for a matching receive...)\n", rank, partner);
        fflush(stdout);
        /* synchronous send never completes because the partner is also sending */
        MPI_Ssend(out, count, MPI_INT, partner, 0, MPI_COMM_WORLD);
        MPI_Recv(in, count, MPI_INT, partner, 0, MPI_COMM_WORLD, MPI_STATUS_IGNORE);
    } else if (!strcmp(v, "ordered")) {
        if (rank % 2 == 0) {
            MPI_Ssend(out, count, MPI_INT, partner, 0, MPI_COMM_WORLD);
            MPI_Recv(in, count, MPI_INT, partner, 0, MPI_COMM_WORLD, MPI_STATUS_IGNORE);
            printf("rank %d: send first, then receive\n", rank);
        } else {
            MPI_Recv(in, count, MPI_INT, partner, 0, MPI_COMM_WORLD, MPI_STATUS_IGNORE);
            MPI_Ssend(out, count, MPI_INT, partner, 0, MPI_COMM_WORLD);
            printf("rank %d: receive first, then send\n", rank);
        }
    } else if (!strcmp(v, "nonblocking")) {
        MPI_Request r[2];
        MPI_Irecv(in, count, MPI_INT, partner, 0, MPI_COMM_WORLD, &r[0]);
        MPI_Isend(out, count, MPI_INT, partner, 0, MPI_COMM_WORLD, &r[1]);
        MPI_Waitall(2, r, MPI_STATUSES_IGNORE);
        printf("rank %d: Irecv + Isend + Waitall completed\n", rank);
    } else if (!strcmp(v, "sendrecv")) {
        MPI_Sendrecv(out, count, MPI_INT, partner, 0, in, count, MPI_INT, partner, 0, MPI_COMM_WORLD, MPI_STATUS_IGNORE);
        printf("rank %d: MPI_Sendrecv completed\n", rank);
    } else { if (!rank) fprintf(stderr, "unknown variant\n"); MPI_Abort(MPI_COMM_WORLD, 2); }

    int ok = 1;
    for (int i = 0; i < count; i++) if (in[i] != partner) { ok = 0; break; }
    double ms = (MPI_Wtime() - t0) * 1000.0;
    MPI_Allreduce(MPI_IN_PLACE, &ok, 1, MPI_INT, MPI_LAND, MPI_COMM_WORLD);
    fflush(stdout);
    MPI_Barrier(MPI_COMM_WORLD);
    if (rank == 0) printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"correct\":%s}\n", ms, size, ok ? "true" : "false");
    MPI_Finalize();
    return 0;
}
