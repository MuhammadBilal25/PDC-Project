/* Module 7: OpenMP - parallel region, parallel for, reduction, scheduling.
 * usage: omp_demo <seq|reduction|static|dynamic|guided> <n> <threads> [chunk]
 * The loop has deliberately uneven iteration cost (cost grows with i) so the
 * difference between static, dynamic and guided scheduling is visible. */
#include "common.h"
#include <math.h>
#ifdef _OPENMP
#include <omp.h>
#endif

static double work(long i, long n) {
    int reps = 1 + (int)(200.0 * i / n);    /* later iterations are more expensive */
    double x = 0;
    for (int k = 0; k < reps; k++) x += sqrt((double)(i + k));
    return x;
}

int main(int argc, char **argv) {
    const char *variant = arg_str(argc, argv, 1, "reduction");
    long n = arg_long(argc, argv, 2, 200000);
    int p = (int)arg_long(argc, argv, 3, 4);
    int chunk = (int)arg_long(argc, argv, 4, 0);
    if (n < 1 || p < 1 || p > 64 || chunk < 0) die("invalid arguments");
#ifndef _OPENMP
    die("built without OpenMP");
#else
    double sum = 0, t0, ms, per_thread[64] = {0};
    long iters[64] = {0};

    if (!strcmp(variant, "seq")) {
        p = 1;
        t0 = now_ms();
        for (long i = 0; i < n; i++) sum += work(i, n);
        ms = now_ms() - t0;
        iters[0] = n;
        per_thread[0] = ms;
    } else {
        omp_sched_t kind = omp_sched_static;
        if (!strcmp(variant, "dynamic")) kind = omp_sched_dynamic;
        else if (!strcmp(variant, "guided")) kind = omp_sched_guided;
        else if (strcmp(variant, "static") && strcmp(variant, "reduction")) die("unknown variant");
        omp_set_schedule(kind, chunk);

        #pragma omp parallel num_threads(p)
        {
            #pragma omp single
            printf("Parallel region: team of %d threads\n", omp_get_num_threads());
        }

        t0 = now_ms();
        #pragma omp parallel num_threads(p)
        {
            int id = omp_get_thread_num();
            double ts = omp_get_wtime();
            #pragma omp for schedule(runtime) reduction(+:sum) nowait
            for (long i = 0; i < n; i++) { sum += work(i, n); iters[id]++; }
            per_thread[id] = (omp_get_wtime() - ts) * 1000.0;
        }
        ms = now_ms() - t0;
    }

    double check = 0;
    for (long i = 0; i < n; i++) check += work(i, n);
    int correct = fabs(check - sum) < 1e-6 * fabs(check);

    printf("Schedule: %s%s, threads: %d, sum = %.4f\n", variant,
           chunk ? "" : " (default chunk)", p, sum);
    for (int i = 0; i < p; i++) fprintf(stdout, "thread %d: %ld iterations, %.3f ms busy\n", i, iters[i], per_thread[i]);
    /* print result line last so the backend can always find it */
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"correct\":%s,\"threads\":[", ms, p, correct ? "true" : "false");
    for (int i = 0; i < p; i++)
        printf("%s{\"id\":%d,\"iterations\":%ld,\"busy_ms\":%.3f}", i ? "," : "", i, iters[i], per_thread[i]);
    printf("]}\n");
#endif
    return 0;
}
