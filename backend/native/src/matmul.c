/* Module 15: Parallel matrix multiplication (shared memory).
 * usage: matmul <seq|pthreads|openmp> <n> <workers>
 * Row-block distribution: worker k computes rows [k*n/p, (k+1)*n/p) of C = A x B. */
#include "common.h"
#include <math.h>
#include <pthread.h>
#ifdef _OPENMP
#include <omp.h>
#endif

static int n;
static double *A, *B, *C, *R;

static void rows(int lo, int hi, double *out) {
    for (int i = lo; i < hi; i++)
        for (int j = 0; j < n; j++) out[i * n + j] = 0;
    for (int i = lo; i < hi; i++)
        for (int k = 0; k < n; k++) {
            double a = A[i * n + k];
            for (int j = 0; j < n; j++) out[i * n + j] += a * B[k * n + j];
        }
}

typedef struct { int lo, hi; } range_t;
static void *worker(void *arg) { range_t *r = arg; rows(r->lo, r->hi, C); return NULL; }

int main(int argc, char **argv) {
    const char *variant = arg_str(argc, argv, 1, "seq");
    n = (int)arg_long(argc, argv, 2, 400);
    int p = (int)arg_long(argc, argv, 3, 4);
    if (n < 1 || n > 3000 || p < 1 || p > 64) die("invalid arguments");
    A = malloc(sizeof(double) * n * n); B = malloc(sizeof(double) * n * n);
    C = malloc(sizeof(double) * n * n); R = malloc(sizeof(double) * n * n);
    unsigned s = 7;
    for (long i = 0; i < (long)n * n; i++) { A[i] = lcg(&s) % 10; B[i] = lcg(&s) % 10; }

    double t0 = now_ms();
    if (!strcmp(variant, "seq")) { p = 1; rows(0, n, C); }
    else if (!strcmp(variant, "pthreads")) {
        pthread_t th[64]; range_t rg[64];
        for (int k = 0; k < p; k++) {
            rg[k] = (range_t){(int)((long)n * k / p), (int)((long)n * (k + 1) / p)};
            pthread_create(&th[k], NULL, worker, &rg[k]);
        }
        for (int k = 0; k < p; k++) pthread_join(th[k], NULL);
        for (int k = 0; k < p; k++) printf("thread %d computed rows %d..%d\n", k, rg[k].lo, rg[k].hi - 1);
    } else if (!strcmp(variant, "openmp")) {
#ifdef _OPENMP
        #pragma omp parallel num_threads(p)
        {
            int k = omp_get_thread_num(), t = omp_get_num_threads();
            rows((int)((long)n * k / t), (int)((long)n * (k + 1) / t), C);
        }
        printf("OpenMP team of %d threads computed row blocks\n", p);
#else
        die("built without OpenMP");
#endif
    } else die("unknown variant");
    double ms = now_ms() - t0;

    rows(0, n, R);
    double maxdiff = 0;
    for (long i = 0; i < (long)n * n; i++) { double d = fabs(C[i] - R[i]); if (d > maxdiff) maxdiff = d; }
    printf("C[0][0] = %.0f, C[n-1][n-1] = %.0f, max difference vs sequential = %g\n", C[0], C[(long)n * n - 1], maxdiff);
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"correct\":%s}\n", ms, p, maxdiff < 1e-9 ? "true" : "false");
    return 0;
}
