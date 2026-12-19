/* Module 3: Parallel sorting. Sequential merge sort vs parallel merge sort.
 * usage: sort <seq|pthreads|openmp> <n> <workers>
 * Parallel version: split into P chunks, sort chunks concurrently, then merge
 * pairs of sorted runs in a tree (each merge level also runs concurrently). */
#include "common.h"
#include <pthread.h>
#ifdef _OPENMP
#include <omp.h>
#endif

static void merge(int *a, int *tmp, long lo, long mid, long hi) {
    long i = lo, j = mid, k = lo;
    while (i < mid && j < hi) tmp[k++] = (a[i] <= a[j]) ? a[i++] : a[j++];
    while (i < mid) tmp[k++] = a[i++];
    while (j < hi) tmp[k++] = a[j++];
    memcpy(a + lo, tmp + lo, (hi - lo) * sizeof(int));
}

static void msort(int *a, int *tmp, long lo, long hi) {
    if (hi - lo < 2) return;
    long mid = lo + (hi - lo) / 2;
    msort(a, tmp, lo, mid);
    msort(a, tmp, mid, hi);
    merge(a, tmp, lo, mid, hi);
}

typedef struct { int *a, *tmp; long lo, mid, hi; int merge_only; } job_t;
static void *run_job(void *arg) {
    job_t *j = arg;
    if (j->merge_only) merge(j->a, j->tmp, j->lo, j->mid, j->hi);
    else msort(j->a, j->tmp, j->lo, j->hi);
    return NULL;
}

int main(int argc, char **argv) {
    const char *variant = arg_str(argc, argv, 1, "seq");
    long n = arg_long(argc, argv, 2, 1000000);
    int p = (int)arg_long(argc, argv, 3, 4);
    if (n < 2 || n > 50000000 || p < 1 || p > 64) die("invalid n or workers");

    int *a = malloc(n * sizeof(int)), *ref = malloc(n * sizeof(int)), *tmp = malloc(n * sizeof(int));
    unsigned s = 42;
    for (long i = 0; i < n; i++) ref[i] = a[i] = (int)(lcg(&s) % 1000000);

    long bounds[65];
    for (int i = 0; i <= p; i++) bounds[i] = n * i / p;

    double t0 = now_ms();
    if (strcmp(variant, "seq") == 0) {
        p = 1;
        msort(a, tmp, 0, n);
    } else if (strcmp(variant, "pthreads") == 0) {
        pthread_t th[64]; job_t jb[64];
        for (int i = 0; i < p; i++) {
            jb[i] = (job_t){a, tmp, bounds[i], 0, bounds[i + 1], 0};
            pthread_create(&th[i], NULL, run_job, &jb[i]);
        }
        for (int i = 0; i < p; i++) pthread_join(th[i], NULL);
        printf("Phase 1: %d threads sorted their chunks\n", p);
        for (int width = 1, level = 1; width < p; width *= 2, level++) {
            int k = 0;
            for (int i = 0; i + width < p; i += 2 * width) {
                int r = (i + 2 * width < p) ? i + 2 * width : p;
                jb[k] = (job_t){a, tmp, bounds[i], bounds[i + width], bounds[r], 1};
                pthread_create(&th[k], NULL, run_job, &jb[k]);
                k++;
            }
            for (int i = 0; i < k; i++) pthread_join(th[i], NULL);
            printf("Merge level %d: %d concurrent merges\n", level, k);
        }
    } else if (strcmp(variant, "openmp") == 0) {
#ifdef _OPENMP
        #pragma omp parallel for num_threads(p) schedule(static, 1)
        for (int i = 0; i < p; i++) msort(a, tmp, bounds[i], bounds[i + 1]);
        printf("Phase 1: OpenMP team of %d sorted chunks\n", p);
        for (int width = 1; width < p; width *= 2) {
            #pragma omp parallel for num_threads(p) schedule(static, 1)
            for (int i = 0; i < p; i += 2 * width) {
                if (i + width < p) {
                    int r = (i + 2 * width < p) ? i + 2 * width : p;
                    merge(a, tmp, bounds[i], bounds[i + width], bounds[r]);
                }
            }
        }
#else
        die("built without OpenMP");
#endif
    } else die("unknown variant");
    double ms = now_ms() - t0;

    int sorted = 1;
    for (long i = 1; i < n; i++) if (a[i - 1] > a[i]) { sorted = 0; break; }
    msort(ref, tmp, 0, n);
    int same = memcmp(a, ref, n * sizeof(int)) == 0;

    printf("First values: ");
    for (long i = 0; i < n && i < 10; i++) printf("%d ", a[i]);
    printf("\nSorted: %s, matches sequential: %s, time = %.3f ms\n", sorted ? "yes" : "no", same ? "yes" : "no", ms);
    printf("@@RESULT {\"time_ms\":%.4f,\"workers\":%d,\"correct\":%s}\n", ms, p, (sorted && same) ? "true" : "false");
    free(a); free(ref); free(tmp);
    return 0;
}
