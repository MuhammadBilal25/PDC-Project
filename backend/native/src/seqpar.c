/* Module 1/2/8: Sequential vs parallel execution, threads, Pthreads create/join.
 * usage: seqpar <seq|pthreads> <n> <threads>
 * Work: sum of an artificially expensive function f(i) over i = 0..n-1. */
#include "common.h"
#include <math.h>
#include <pthread.h>

static double f(long i) {
    double x = (double)(i % 1000) / 1000.0, acc = 0;
    for (int k = 0; k < 50; k++) acc += sin(x * k) * cos(x + k);
    return acc;
}

typedef struct { int id; long lo, hi; double partial; double ms; } task_t;

static void *worker(void *arg) {
    task_t *t = arg;
    double t0 = now_ms(), s = 0;
    for (long i = t->lo; i < t->hi; i++) s += f(i);
    t->partial = s;
    t->ms = now_ms() - t0;
    return NULL;
}

int main(int argc, char **argv) {
    const char *variant = arg_str(argc, argv, 1, "seq");
    long n = arg_long(argc, argv, 2, 2000000);
    int p = (int)arg_long(argc, argv, 3, 4);
    if (n < 1 || p < 1 || p > 64) die("invalid n or threads");

    double t0 = now_ms(), total = 0;
    if (strcmp(variant, "seq") == 0) {
        p = 1;
        for (long i = 0; i < n; i++) total += f(i);
        printf("Sequential: one worker processed all %ld elements\n", n);
    } else if (strcmp(variant, "pthreads") == 0) {
        pthread_t th[64];
        task_t tk[64];
        long chunk = n / p, rem = n % p, lo = 0;
        for (int i = 0; i < p; i++) {
            long len = chunk + (i < rem ? 1 : 0);
            tk[i] = (task_t){i, lo, lo + len, 0, 0};
            lo += len;
            printf("pthread_create -> thread %d gets [%ld, %ld)\n", i, tk[i].lo, tk[i].hi);
            pthread_create(&th[i], NULL, worker, &tk[i]);
        }
        for (int i = 0; i < p; i++) {
            pthread_join(th[i], NULL);
            printf("pthread_join   <- thread %d partial=%.4f (%.2f ms)\n", i, tk[i].partial, tk[i].ms);
            total += tk[i].partial;
        }
    } else die("unknown variant");
    double ms = now_ms() - t0;

    /* correctness: compare with a sequential recomputation on a sample-free check */
    double check = 0;
    for (long i = 0; i < n; i++) check += f(i);
    int correct = fabs(check - total) < 1e-6 * (fabs(check) + 1);

    printf("Total = %.6f, time = %.3f ms\n", total, ms);
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"value\":%.6f,\"correct\":%s}\n",
           ms, p, total, correct ? "true" : "false");
    return 0;
}
